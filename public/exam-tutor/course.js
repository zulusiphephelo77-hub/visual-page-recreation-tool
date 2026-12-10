"use strict";
// This sample is available before a learner connects any source material.
const SetupTest = {
  title: "Workspace check",
  subject: "Study setup",
  id: "setup",
  questions: [{
      id: "goal",
      type: "short",
      prompt: "What would you like to feel more confident about before your exam?",
      marks: 1,
      placeholder: "Write your study goal here…"
    },
    {
      id: "style",
      type: "single",
      prompt: "Which would you like your tutor to focus on?",
      marks: 1,
      options: ["Working through examples", "Practising exam questions", "Understanding the theory"]
    }
  ]
};
const Sample = {
  subject: "Linear regression",
  format: "Short explanations and calculations. Each part carries its own marks.",
  source: "Built-in practice · Linear regression",
  id: "sample",
  lessons: [{
      title: "Reading a regression line",
      difficulty: "Foundation",
      topics: ["Slope", "Intercept", "Continuous predictions"],
      refs: ["Practice notes · §1"],
      sections: [{
          title: "What the line predicts",
          text: "Linear regression fits a straight line to describe how a numerical outcome changes with an input. A delivery company can use distance to estimate a journey’s cost. The estimate is a continuous value, such as R34.50."
        },
        {
          title: "Read the equation",
          text: "In ŷ = mx + b, x is the input and ŷ is the predicted outcome. The slope m is the change in the prediction for each extra unit of x. The intercept b is the prediction at x = 0.",
          table: [
            ["Symbol", "In a delivery estimate"],
            ["x", "Distance in kilometres"],
            ["m", "Extra rand per kilometre"],
            ["b", "Base charge in rand"]
          ]
        },
        {
          title: "Worked example",
          text: "A courier quotes ŷ = 3x + 5. At 4 km, substitute x = 4. Multiply 3 × 4 to get 12, then add 5. The estimated charge is R17."
        },
        {
          title: "Try the model",
          text: "Move one control at a time. Watch which change tilts the line and which one shifts it vertically.",
          simulation: "regression"
        },
        {
          title: "Revision note",
          text: "Remember “slope per step, intercept at zero”. A common mistake is swapping the intercept and slope. Always include the output unit when interpreting a prediction."
        }
      ],
      questions: [{
          id: "outcome",
          type: "single",
          prompt: "Which outcome is a suitable target for linear regression?",
          options: ["Delivery cost in rand", "Parcel colour", "Delivery zone name"],
          marks: 1,
          correct: "Delivery cost in rand",
          model: "Delivery cost is numerical and can vary continuously."
        },
        {
          id: "coeff",
          type: "multi",
          prompt: "For ŷ = 4x + 8, select both true statements.",
          options: ["The slope is 4.", "The intercept is 4.", "The predicted value at zero is 8.",
            "Every prediction is 8."
          ],
          marks: 2,
          correct: ["The slope is 4.", "The predicted value at zero is 8."],
          model: "The coefficient of x is 4. Setting x to zero leaves 8."
        },
        {
          id: "predict",
          prompt: "A courier estimates the cost in rand using ŷ = 4x + 8. A trip covers 6 km.",
          parts: [{
              id: "product",
              type: "calculation",
              prompt: "Calculate the distance-dependent charge. Enter the amount in rand.",
              marks: 1,
              correct: 24,
              model: "4 × 6 = R24."
            },
            {
              id: "total",
              type: "calculation",
              prompt: "Give the final estimated cost in rand.",
              marks: 1,
              correct: 32,
              model: "R24 + R8 = R32."
            }
          ]
        }
      ]
    },
    {
      title: "Checking prediction errors",
      difficulty: "Intermediate",
      topics: ["Residuals", "Overprediction", "Model limitations"],
      refs: ["Practice notes · §2"],
      sections: [{
          title: "Compare a prediction with an observation",
          text: "A residual is the observed value minus the predicted value. It measures how far a single observation sits above or below the fitted line. Its unit is the same as the outcome."
        },
        {
          title: "Worked example",
          text: "A model predicts R38 and the actual cost is R35. The residual is 35 − 38 = −3 rand. The model overpredicted by R3. If the actual cost had been R40, the residual would have been +2 rand."
        },
        {
          title: "Interpret the sign",
          text: "Positive means the observation is above the line. Negative means it is below. A zero residual on one trip does not guarantee accurate predictions on other trips.",
          table: [
            ["Residual", "Interpretation"],
            ["+5", "The model underpredicted by 5."],
            ["−5", "The model overpredicted by 5."]
          ]
        },
        {
          title: "Revision note",
          text: "Write actual minus predicted in that order. Check that new inputs are within the range used to fit the line. Extrapolating can make a plausible-looking estimate unreliable."
        }
      ],
      questions: [{
          id: "residual",
          type: "calculation",
          prompt: "A trip actually costs R41. The model predicted R45. Enter the signed residual in rand.",
          marks: 1,
          correct: -4,
          model: "41 − 45 = −4 rand."
        },
        {
          id: "sign",
          type: "single",
          prompt: "What does a negative residual tell you?",
          options: ["The model overpredicted.", "The model underpredicted.", "The model fitted exactly."],
          marks: 1,
          correct: "The model overpredicted.",
          model: "The observation is smaller than the prediction."
        },
        {
          id: "limit",
          type: "single",
          prompt: "A model was fitted on trips of 1–10 km. Which estimate involves extrapolation?",
          options: ["3 km", "8 km", "18 km"],
          marks: 1,
          correct: "18 km",
          model: "18 km lies outside the observed range."
        }
      ]
    }
  ],
  mock: {
    title: "Linear regression mock exam",
    questions: [{
        id: "purpose",
        type: "single",
        prompt: "Select the target a linear regression can predict directly.",
        options: ["Daily electricity use in kWh", "The name of an electricity supplier", "A meter’s colour"],
        marks: 1,
        correct: "Daily electricity use in kWh",
        model: "Energy use in kWh is a continuous numerical value."
      },
      {
        id: "usage",
        prompt: "A model of daily energy use is ŷ = 2x + 7. On a day with x = 5, actual use was 20 kWh.",
        parts: [{
            id: "base",
            type: "short",
            prompt: "Enter the intercept.",
            marks: 1,
            correct: 7,
            model: "At x = 0 the prediction is 7 kWh."
          },
          {
            id: "prediction",
            type: "calculation",
            prompt: "Enter the predicted use in kWh.",
            marks: 1,
            correct: 17,
            model: "2 × 5 + 7 = 17 kWh."
          },
          {
            id: "error",
            type: "calculation",
            prompt: "Enter the signed residual in kWh.",
            marks: 1,
            correct: 3,
            model: "20 − 17 = +3 kWh."
          }
        ]
      },
      {
        id: "range",
        type: "multi",
        prompt: "Select both correct interpretations.",
        options: ["The model underpredicted use on this day.", "The model overpredicted use on this day.",
          "Each extra input unit increases predicted use by 2 kWh.", "The slope equals 7."
        ],
        marks: 2,
        correct: ["The model underpredicted use on this day.",
          "Each extra input unit increases predicted use by 2 kWh."
        ],
        model: "A positive residual indicates underprediction. The coefficient of x is 2."
      }
    ]
  }
};

function leaves(test) {
  return test.questions.flatMap((q, i) => (q.parts || [q]).map((p, j) => ({
    ...p,
    stem: q.prompt,
    key: q.parts ? q.id + "." + p.id : q.id,
    label: String(i + 1) + (q.parts ? String.fromCharCode(97 + j) : ""),
    topic: q.topic || q.prompt
  })));
}

function answered(v) {
  return Array.isArray(v) ? v.length > 0 : Boolean(String(v ?? "").trim());
}

function markSample(test, answers) {
  return leaves(test).map(p => {
    const v = answers[p.key], corr = Array.isArray(p.correct) ? p.correct.join(" | ") : p.correct !== undefined ? String(p.correct) : "";
    const d = p.distractors, whyOf = x => d && Object.hasOwn(d, x) ? d[x] : "";
    let earned = 0, feedback;
    if (answered(v)) {
      if (Array.isArray(p.correct)) {
        const sel = new Set(Array.isArray(v) ? v : []);
        const right = [...sel].filter(x => p.correct.includes(x)).length;
        earned = Math.max(0, Math.round(p.marks * (2 * right - sel.size) / p.correct.length));
      } else if (typeof p.correct === "number") {
        const m = String(v).trim().match(/^(?:R\s*)?([+−-]?\d+(?:[.,]\d+)?)\s*(?:rand|kWh)?[.!]?$/i);
        earned = m && Number(m[1].replace("−", "-").replace(",", ".")) === p.correct ? p.marks : 0;
      } else earned = v === p.correct ? p.marks : 0;
    }
    if (!answered(v)) feedback = "Unanswered (0/" + p.marks + ")." + (corr ? " Correct answer: " + corr + "." : "");
    else if (["single", "multi"].includes(p.type) && p.correct !== undefined) {
      if (earned === p.marks) feedback = "Correct." + (p.model ? " " + p.model : "");
      else if (p.type === "single") {
        const w = whyOf(v);
        feedback = 'Incorrect ("' + v + '"): ' + (w ? w + " " : "does not match the correct answer. ") + "Correct answer: " + corr + "." + (p.model ? " " + p.model : "");
      } else {
        const sel = Array.isArray(v) ? v : [], bad = sel.filter(x => !p.correct.includes(x)), miss = p.correct.filter(x => !sel.includes(x));
        const rs = [...bad.map(w => '"' + w + '" is incorrect' + (whyOf(w) ? ": " + whyOf(w) : ".")), ...(miss.length ? ["Missed: " + miss.join(" | ") + "."] : [])].join(" ");
        feedback = (earned > 0 ? "Partial (" + earned + "/" + p.marks + "). " : "") + rs + " Correct answer: " + corr + "." + (p.model ? " " + p.model : "");
      }
    } else if (typeof p.correct === "number") {
      feedback = earned === p.marks ? "Correct." : 'Submitted "' + String(v).trim() + '" ≠ expected (' + corr + "). Review the model solution.";
    } else feedback = earned === p.marks ? "Correct." : earned > 0 ? "Partial credit." : "Compare with the worked solution.";
    return { key: p.key, earned, model: p.model, ...(corr ? { correct: corr } : {}), feedback, topic: p.topic };
  });
}

function makeBackup(test, answers) {
  const parts=leaves(test);
  const lines=[test.subject,test.title,"Total marks: "+parts.reduce((n,p)=>n+p.marks,0)];
  for (const p of parts) {
    const v=answers[p.key];
    const value=Array.isArray(v)?v.join(" | "):String(v??"");
    lines.push(p.label+". "+(p.stem!==p.prompt?p.stem+" — ":"")+p.prompt+" ("+p.marks+" marks)\n"+
      (answered(v)?value:"[Unanswered]"+(value?"\n"+value:"")));
  }
  lines.push("Mark my answers according to the allocated marks, explain my mistakes, update my cumulative performance and continue teaching the next lesson.");
  return lines.join("\n\n");
}
if (typeof module !== "undefined" && module.exports) module.exports = {
  Sample,
  SetupTest,
  leaves,
  answered,
  markSample,
  makeBackup
};
