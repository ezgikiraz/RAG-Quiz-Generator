import { useState } from "react";
import "./App.css";

function App() {
  const [selectedFile, setSelectedFile] = useState(null);
  const [questionCount, setQuestionCount] = useState(5);
  const [difficulty, setDifficulty] = useState("easy");
  const [quiz, setQuiz] = useState([]);
  const [answers, setAnswers] = useState({});
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [submitted, setSubmitted] = useState(false);

  const handleGenerateQuiz = async () => {
    if (!selectedFile) {
      setError("Please upload a PDF file first.");
      return;
    }

    setLoading(true);
    setError("");
    setQuiz([]);
    setAnswers({});
    setSubmitted(false);

    const formData = new FormData();
    formData.append("file", selectedFile);
    formData.append("question_count", questionCount);
    formData.append("difficulty", difficulty);

    try {
      const response = await fetch("http://127.0.0.1:8000/generate-quiz", {
        method: "POST",
        body: formData,
      });

      const data = await response.json();

      if (!response.ok) {
        throw new Error(data.detail || "Quiz could not be generated.");
      }

      setQuiz(data.quiz || []);
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  };

  const handleAnswerChange = (questionIndex, selectedOption) => {
    setAnswers({
      ...answers,
      [questionIndex]: selectedOption,
    });
  };

  const calculateScore = () => {
    return quiz.reduce((score, item, index) => {
      return answers[index] === item.correct_answer ? score + 1 : score;
    }, 0);
  };

  return (
    <main className="page">
      <section className="card hero-card">
        <h1>Academic PDF Quiz Generator</h1>
        <p className="subtitle">
          Upload a PDF, choose quiz parameters, and generate document-grounded multiple-choice questions.
        </p>

        <div className="form-grid">
          <div className="upload-box">
            <span>Upload PDF</span>
            <input
              id="pdf-upload"
              type="file"
              accept=".pdf,application/pdf"
              onChange={(event) => {
                const file = event.target.files[0];

                if (!file) {
                  setSelectedFile(null);
                  return;
                }

                const isPdf =
                  file.type === "application/pdf" ||
                  file.name.toLowerCase().endsWith(".pdf");

                if (!isPdf) {
                  setSelectedFile(null);
                  setError("Only PDF files are allowed.");
                  event.target.value = "";
                  return;
                }

                setError("");
                setSelectedFile(file);
              }}
            />
            <label className="file-button" htmlFor="pdf-upload">
              Choose PDF File
            </label>
            <p className="file-name">{selectedFile ? selectedFile.name : "No file selected"}</p>
          </div>

          <div className="control-group">
            <span>Question Count</span>
            <div className="button-row">
              {[5, 10, 15].map((count) => (
                <button
                  key={count}
                  className={questionCount === count ? "selected" : ""}
                  onClick={() => setQuestionCount(count)}
                  type="button"
                >
                  {count}
                </button>
              ))}
            </div>
          </div>

          <div className="control-group">
            <span>Difficulty</span>
            <div className="button-row">
              {["easy", "medium", "hard"].map((level) => (
                <button
                  key={level}
                  className={difficulty === level ? "selected" : ""}
                  onClick={() => setDifficulty(level)}
                  type="button"
                >
                  {level}
                </button>
              ))}
            </div>
          </div>
        </div>

        <button className="generate-button" onClick={handleGenerateQuiz} disabled={loading} type="button">
          {loading ? "Generating Quiz..." : "Generate Quiz"}
        </button>

        {error && <p className="error-message">{error}</p>}
      </section>

      {quiz.length > 0 && (
        <section className="quiz-section">
          <div className="section-header">
            <h2>Generated Quiz</h2>
            <p>{quiz.length} questions · {difficulty} level</p>
          </div>

          {quiz.map((item, index) => (
            <article className="question-card" key={`${item.question}-${index}`}>
              <h3>{index + 1}. {item.question}</h3>

              <div className="options-list">
                {item.options.map((option) => {
                  const isSelected = answers[index] === option;
                  const isCorrect = submitted && option === item.correct_answer;
                  const isWrong = submitted && isSelected && option !== item.correct_answer;

                  return (
                    <label
                      className={`option ${isSelected ? "chosen" : ""} ${isCorrect ? "correct" : ""} ${isWrong ? "wrong" : ""}`}
                      key={option}
                    >
                      <input
                        type="radio"
                        name={`question-${index}`}
                        value={option}
                        checked={isSelected}
                        onChange={() => handleAnswerChange(index, option)}
                        disabled={submitted}
                      />
                      {option}
                    </label>
                  );
                })}
              </div>

              {submitted && (
                <div className="explanation">
                  <strong>Correct answer:</strong> {item.correct_answer}
                  <p>{item.explanation}</p>
                </div>
              )}
            </article>
          ))}

          {!submitted ? (
            <button className="submit-button" onClick={() => setSubmitted(true)} type="button">
              Submit Answers
            </button>
          ) : (
            <div className="score-box">
              Your Score: {calculateScore()} / {quiz.length}
            </div>
          )}
        </section>
      )}
    </main>
  );
}

export default App;
