from fastapi import FastAPI, File, UploadFile, HTTPException, Form
from fastapi.middleware.cors import CORSMiddleware
from dotenv import load_dotenv
import fitz  # PyMuPDF
import google.generativeai as genai
import json
import os
import re

load_dotenv()

GEMINI_API_KEY = os.getenv("GEMINI_API_KEY")

if GEMINI_API_KEY:
    genai.configure(api_key=GEMINI_API_KEY)

app = FastAPI()

app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)


@app.get("/")
def home():
    return {"message": "RAG Quiz Backend is running"}


@app.get("/health")
def health_check():
    return {"status": "ok"}


def extract_pdf_text(pdf_bytes: bytes) -> str:
    document = fitz.open(stream=pdf_bytes, filetype="pdf")
    extracted_text = ""

    for page in document:
        extracted_text += page.get_text()

    document.close()
    return extracted_text.strip()


def clean_ai_json_response(response_text: str) -> str:
    cleaned_text = response_text.strip()
    cleaned_text = re.sub(r"^```json", "", cleaned_text)
    cleaned_text = re.sub(r"^```", "", cleaned_text)
    cleaned_text = re.sub(r"```$", "", cleaned_text)
    return cleaned_text.strip()


@app.post("/extract-text")
async def extract_text_from_pdf(file: UploadFile = File(...)):
    if file.content_type != "application/pdf":
        raise HTTPException(status_code=400, detail="Please upload a PDF file.")

    pdf_bytes = await file.read()

    try:
        extracted_text = extract_pdf_text(pdf_bytes)

        if not extracted_text:
            raise HTTPException(status_code=400, detail="No readable text found in this PDF.")

        return {
            "filename": file.filename,
            "character_count": len(extracted_text),
            "preview": extracted_text[:1000]
        }

    except Exception as error:
        raise HTTPException(status_code=500, detail=f"PDF could not be processed: {str(error)}")


@app.post("/generate-quiz")
async def generate_quiz(
    file: UploadFile = File(...),
    question_count: int = Form(...),
    difficulty: str = Form(...)
):
    if not GEMINI_API_KEY:
        raise HTTPException(status_code=500, detail="Gemini API key is missing. Please check your .env file.")

    if file.content_type != "application/pdf":
        raise HTTPException(status_code=400, detail="Please upload a PDF file.")

    if question_count not in [5, 10, 15]:
        raise HTTPException(status_code=400, detail="Question count must be 5, 10, or 15.")

    allowed_difficulties = ["easy", "medium", "hard"]
    if difficulty.lower() not in allowed_difficulties:
        raise HTTPException(status_code=400, detail="Difficulty must be easy, medium, or hard.")

    pdf_bytes = await file.read()
    extracted_text = extract_pdf_text(pdf_bytes)

    if not extracted_text:
        raise HTTPException(status_code=400, detail="No readable text found in this PDF.")

    limited_text = extracted_text[:20000]

    prompt = f"""
You are an educational quiz generator for a RAG-based learning system.

Generate exactly {question_count} multiple-choice questions.
Difficulty level: {difficulty.lower()}.

Rules:
- Use only the provided PDF content.
- Do not use outside knowledge.
- Each question must have exactly 4 options.
- Only one option must be correct.
- Include a short explanation for the correct answer.
- Return only valid JSON.
- Do not include markdown formatting.

JSON format:
[
  {{
    "question": "Question text",
    "options": ["Option A", "Option B", "Option C", "Option D"],
    "correct_answer": "Option A",
    "explanation": "Short explanation based on the PDF content"
  }}
]

PDF content:
{limited_text}
"""

    try:
        model = genai.GenerativeModel("gemini-3.5-flash")
        response = model.generate_content(prompt)
        cleaned_response = clean_ai_json_response(response.text)
        quiz_data = json.loads(cleaned_response)

        return {
            "filename": file.filename,
            "question_count": question_count,
            "difficulty": difficulty.lower(),
            "quiz": quiz_data
        }

    except json.JSONDecodeError:
        raise HTTPException(status_code=500, detail="AI response was not valid JSON. Please try again.")
    except Exception as error:
        raise HTTPException(status_code=500, detail=f"Quiz could not be generated: {str(error)}")