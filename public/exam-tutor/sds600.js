"use strict";
// Tutor-created practice aligned to the user's SDS600 study guide and exam pointers.
const SDS600Pack = (() => {
  const chapters = ["Foundations of statistics", "Probability", "Inferential statistics", "Hypothesis testing",
    "Pearson correlation"
  ];
  const pages = ["3–5", "6–7", "8–9", "10–11", "12–13"];

  function written(id, prompt, marks, type = "theory") {
    return {
      id,
      prompt,
      marks,
      type
    };
  }

  function choice(id, prompt, options, correct, marks = 2) {
    return {
      id,
      prompt,
      options,
      correct,
      marks,
      type: Array.isArray(correct) ? "multi" : "single",
      model: Array.isArray(correct) ? correct.join("; ") : correct
    };
  }

  function number(id, prompt, correct, marks = 2) {
    return {
      id,
      prompt,
      type: "short",
      correct,
      marks,
      model: String(correct)
    };
  }
  const data = [
    [1, "Data types and measurement scales", "Easy",
      "A population contains every unit in the group you want to describe. A sample is the subset you observe. A statistic calculated from a sample can estimate a population parameter.",
      "Richfield has 1,000 students. You survey 100 of them about monthly spending. The population size is N = 1,000. Your sample size is n = 100. The average from the 100 responses is a statistic.",
      "A numeric label can still represent a category. A student number identifies a student; averaging student numbers has no statistical meaning.",
      "Classify a delivery zone, a satisfaction band, a Celsius reading and a parcel weight. Justify the permitted comparisons.",
      "Create a NumPy vector holding three parcel weights. Print its shape and its sample mean."
    ],
    [1, "Mean, median, mode and skewness", "Easy",
      "The mean uses every magnitude. The median uses ordered positions. The mode uses frequencies, so it works even for nominal categories.",
      "For 2, 3, 3, 4, 18, the mean is 30 ÷ 5 = 6. The median and mode are both 3. An extreme high value pulls the mean upward. In the guide's IBM income example the mean is 6,503 and the median is 4,919. The median better represents a typical employee in this skewed distribution.",
      "Sort before finding the median. With an even count, average the two middle numerical values.",
      "Using weekly takings of 12, 13, 14, 14 and 47, find mean, median and mode. Justify the most representative measure.",
      "Use NumPy to calculate the mean and median of [12,13,14,14,47]. Show the output."
    ],
    [1, "Variance, standard deviation and CV", "Medium",
      "Sample variance measures squared distance from the sample mean. Estimating the mean uses one degree of freedom, so the sample denominator is n − 1. Standard deviation restores the original unit.",
      "For 2, 4, 6 the mean is 4. Squared deviations are 4, 0, 4. Divide their sum by 2 to get s² = 4. Then s = 2 and CV = 2 ÷ 4 × 100 = 50%.",
      "Distinguish the unitless ratio from a percentage. CV is appropriate for a meaningful nonzero mean on a ratio scale.",
      "Calculate the sample variance, standard deviation and percentage CV for 3, 6 and 9. Show each denominator and interpret the CV.",
      "Write NumPy code for sample SD and percentage CV of [3,6,9]. Explain ddof=1."
    ],
    [1, "NumPy arrays, matrices and indexing", "Medium",
      "A vector has one axis. A matrix has two. Shape records each axis length in order. Indexing starts at zero; a slice excludes its stop position.",
      "For A = [[2,4,6],[8,10,12]], the shape is (2,3). A[1,0] is 8. A[:,1] gives the column [4,10].",
      "A[1] selects the second row; it does not select the second column.",
      "Give the shape, A[1,1] and A[:,0] for A = [[3,7],[5,9],[2,4]]. Explain your index choices.",
      "Create that 3 × 2 matrix using np.array. Print the first column and last row."
    ],
    [1, "Axis, transpose, copies and matrix multiplication", "Medium",
      "Reducing along axis 0 collapses rows and leaves one result per column. A transpose swaps axes. A slice may share memory; .copy() gives independent values.",
      "For A = [[1,2],[3,4]], sum(axis=0) gives [4,6]. A.T is [[1,3],[2,4]]. A @ [10,1] gives [12,34] through row-by-column multiplication.",
      "The * operator multiplies elementwise. With @, the inner dimensions must agree.",
      "For A = [[1,2],[3,4]], compute the row sums and A @ [2,3]. Show the two dot products.",
      "Make an independent copy of A's first column, replace its first value and print A to show it is unchanged."
    ],
    [2, "Probability, union and conditional probability", "Medium",
      "A union includes either event or both. Subtract the intersection once to avoid counting it twice. Conditional probability restricts the denominator to observations satisfying the condition.",
      "In 100 visits, 40 include A, 30 include B, and 10 include both. P(A ∪ B) = (40 + 30 − 10)/100 = 0.60. Among the 30 B visits, 10 include A, so P(A | B) = 1/3.",
      "The conditioning event determines the denominator. IBM attrition among overtime workers (30.5%) and among other workers (10.4%) use different denominators.",
      "In 200 orders, 80 contain A, 60 contain B and 20 contain both. Calculate the union and P(B | A). Explain the denominators.",
      "Use Boolean arrays a and b to calculate the sample proportions for A union B and P(B given A). Include the zero-denominator case."
    ],
    [2, "Independence and mutually exclusive events", "Medium",
      "Independent events satisfy P(A ∩ B) = P(A)P(B). Mutually exclusive events cannot occur together, so their intersection has probability zero.",
      "On a fair die, A = even and B = above 4. Both happen only on 6. P(A)P(B) = 1/2 × 1/3 = 1/6, equal to P(A ∩ B), so they are independent.",
      "Disjoint positive-probability events are dependent: seeing one rules out the other.",
      "For a fair die, let A = even and B = odd. Test mutual exclusivity and independence numerically.",
      "Write a function that tests numerical independence using np.isclose(p_ab, p_a*p_b). Test the even/odd example."
    ],
    [2, "Poisson counts and Python", "Hard",
      "A Poisson model describes counts over an interval under a stable rate and independent increments. Scale the expected count λ to the exact time interval before calculating.",
      "At 3 calls per hour, 20 minutes gives λ = 1. For exactly two calls, e⁻¹ × 1² / 2! ≈ 0.1839. For at least one call use 1 − P(X = 0).",
      "pmf gives an exact count. cdf(k) includes k. For P(X ≥ k), use sf(k − 1).",
      "At 6 requests per hour, calculate the probability of exactly 2 requests in 20 minutes. Show λ and round to four decimals.",
      "Use scipy.stats.poisson to compute exactly 2 and at least 2 with a mean of 2; explain your functions."
    ],
    [3, "Standard error, t and margin of error", "Hard",
      "The standard error measures the sampling variability of the mean. For unknown population SD use s/√n and a t critical value with n − 1 degrees of freedom in this module.",
      "For n = 25 and s = 10, SE = 10/5 = 2. With t* = 2.064, MOE = 2.064 × 2 = 4.128.",
      "SD describes individual observations; SE describes the estimate's variability. With known population SD use the appropriate z critical value.",
      "For n=16, s=8 and t*=2.131, compute SE, df and MOE. Explain which quantity describes the uncertainty in the mean.",
      "Use stats.t.ppf to obtain a two-sided 95% critical value for n=16. Compute MOE for s=8."
    ],
    [3, "Confidence intervals, interpretation and Python", "Hard",
      "A two-sided confidence interval extends one margin of error on each side of the sample mean. Increasing confidence widens it; increasing n generally narrows it at comparable spread.",
      "With mean 50, SE 2 and t* 2.064, form 50 ± 4.128 to get [45.872, 54.128]. Across repeated samples, approximately 95% of intervals constructed by this procedure cover the true mean.",
      "A confidence interval describes the population mean. It does not contain 95% of individual observations by definition.",
      "For mean 72, s=8, n=16, t*=2.131, build and interpret the 95% t interval. Explain the effect of higher confidence.",
      "Construct the same interval with stats.t.interval(0.95, df=15, loc=72, scale=se). Calculate se first."
    ],
    [4, "ANOVA hypotheses, assumptions, calculations and Python", "Hard",
      "One-way ANOVA compares variation between group means with variation within groups. H₀ states all population means are equal. H₁ states at least one differs.",
      "For k=3 groups and N=12, suppose SSB=36 and SSW=27. MSB=36/2=18. MSW=27/9=3. F=18/3=6. If the supplied p-value is below α, reject H₀. Use Tukey HSD to locate differing pairs.",
      "F near 1 is consistent with H₀, not proof of equality. Check independent observations, approximate normality within groups and comparable variances. Levene's test addresses equal variances.",
      "For groups [2,4,6], [5,7,9], [8,10,12], calculate SSB, SSW, df, MSB, MSW and F. Explain how to use a supplied p-value.",
      "Use stats.levene and stats.f_oneway on those three groups. Write the decision rule at 5% and identify a suitable post-hoc test."
    ],
    [5, "Pearson r, conditions and calculation tables", "Hard",
      "Pearson's r measures strength and direction of linear association. Use paired numerical data, a roughly linear pattern and no dominant outlier. Check independent observations and approximate bivariate normality for the small-sample t-test.",
      "For paired values (1,2), (2,4), (3,6), the five column totals are Σx=6, Σy=12, Σx²=14, Σy²=56, Σxy=28. The numerator is 84−72=12. The denominator is √(6×24)=12. Hence r=1.",
      "Plot first. Anscombe's quartet illustrates similar numerical summaries with different shapes. A single outlier or a confounder can distort the interpretation.",
      "Build the x, y, x², y², xy table for (1,4),(2,3),(3,2). Compute r and interpret the pattern.",
      "Use scipy.stats.pearsonr on these pairs. Name two features to inspect in a scatterplot before interpreting r."
    ],
    [5, "R² and regression preview", "Hard",
      "In simple linear regression with an intercept, R² = r². It gives the proportion of variation in the response accounted for by the fitted line. A slope is change per unit of input.",
      "If r = −0.8, R² = 0.64. The fitted line accounts for 64% of response variation. For ŷ = 20 − 2x, x = 3 predicts 14. The response falls by 2 units per additional unit of x.",
      "Squaring loses the sign. A large R² does not establish causation. Interpret predictions within the observed input range.",
      "A model gives r=−0.70 and ŷ=15−0.5x. Interpret R², slope and the prediction at x=4.",
      "Use linregress on paired observations, calculate rvalue**2 and predict at one observed x."
    ],
    [5, "Correlation hypothesis testing and Python", "Advanced",
      "Test H₀: ρ = 0 against H₁: ρ ≠ 0. The t statistic compares the observed correlation to sampling variability with n − 2 degrees of freedom.",
      "With r = 0.6 and n = 10, t = 0.6√(8/0.64) ≈ 2.121. At two-sided α = 0.05, t* = 2.306. Since |t| < 2.306, fail to reject H₀.",
      "Use two tails for a two-sided alternative. A non-significant result does not establish zero association.",
      "For n=12 and r=0.65, compute t and df, compare to supplied t*=2.228, and state a two-sided decision at 5%.",
      "Calculate a two-sided p-value using 2*stats.t.sf(abs(t), df). Explain why abs(t) matters."
    ]
  ];
  const formulas = {
    2: "x̄ = Σxᵢ / n",
    3: "s² = Σ(xᵢ − x̄)² / (n − 1)       s = √s²       CV% = 100s / x̄",
    6: "P(A ∪ B) = P(A) + P(B) − P(A ∩ B)       P(A | B) = P(A ∩ B) / P(B)",
    7: "P(A ∩ B) = P(A)P(B)",
    8: "P(X = k) = exp(−λ) λᵏ / k!",
    9: "SE = s / √n       MOE = t* × SE",
    10: "CI = x̄ ± t* × s / √n",
    11: "SSB = Σ nᵢ(x̄ᵢ − x̄)²       SSW = Σ (nᵢ − 1)sᵢ²       F = MSB / MSW",
    12: "r = (nΣxy − ΣxΣy) / √[(nΣx² − (Σx)²)(nΣy² − (Σy)²)]",
    13: "R² = r²       ŷ = a + bx",
    14: "t = r √[(n − 2)/(1 − r²)]"
  };
  const snippets = {
    2: "np.median([2, 3, 3, 4, 18])",
    3: "s = np.std(x, ddof=1)\ncv_pct = 100 * s / np.mean(x)",
    4: "A = np.array([[2, 4, 6], [8, 10, 12]])\nprint(A.shape, A[1, 0], A[:, 1])",
    5: "column = A[:, 0].copy()\nprint(A.T, A.sum(axis=0))",
    6: "p_a_given_b = (a & b).sum() / b.sum()  # when b.sum() > 0",
    7: "independent = np.isclose(p_ab, p_a * p_b)",
    8: "stats.poisson.pmf(2, mu=1)\nstats.poisson.sf(0, mu=1)",
    9: "critical = stats.t.ppf(0.975, df=n-1)",
    10: "stats.t.interval(0.95, df=n-1, loc=x_bar, scale=s/np.sqrt(n))",
    11: "F, p = stats.f_oneway(group_a, group_b, group_c)\n_, p_equal_var = stats.levene(group_a, group_b, group_c)",
    12: "r, p = stats.pearsonr(x, y)",
    13: "fit = stats.linregress(x, y)\nprint(fit.rvalue**2)",
    14: "df = n - 2\nt = r * np.sqrt(df / (1 - r**2))\np = 2 * stats.t.sf(abs(t), df)"
  };
  const lessons = data.map(([ch, title, difficulty, definition, example, trap, calc, python], i) => {
    const n = i + 1,
      chapter = "Chapter " + ch + " — " + chapters[ch - 1],
      refs = ["SDS600 Exam Study Guide · pp. " + pages[ch - 1]];
    const sections = [{
      title: "Exam-ready definition",
      text: definition
    }, {
      title: "Worked example",
      text: example,
      math: formulas[n],
      code: snippets[n]
    }, {
      title: "Exam trap and revision summary",
      text: trap
    }];
    const questions = [written("method", calc, 6, "calculation"), written("code", python, 4,
    "programming")];
    return {
      id: "sds-" + n,
      title,
      chapter,
      difficulty,
      refs,
      topics: [title],
      sections,
      questions
    };
  });
  lessons[0].sections = [{
      title: "1.1 Population and sample",
      text: data[0][4],
      simulation: "population"
    },
    {
      title: "Exam-ready definitions",
      text: "Name the group first, then decide where the value came from.",
      table: [
        ["Term", "Definition"],
        ["Population", "All units covered by the research question."],
        ["Sample", "The selected units actually observed."],
        ["Parameter", "A numerical feature of the population."],
        ["Statistic", "A numerical feature calculated from a sample."]
      ]
    },
    {
      title: "Symbols to memorise",
      text: "Use the population and sample symbols consistently when writing formulas.",
      table: [
        ["Measurement", "Population", "Sample"],
        ["Number of observations", "N", "n"],
        ["Mean", "μ", "x̄"],
        ["Variance", "σ²", "s²"],
        ["Standard deviation", "σ", "s"]
      ]
    },
    {
      title: "1.2 Measurement scales",
      text: "Ask whether values are labels, ordered categories, equally spaced measurements, or measurements with a true zero.",
      table: [
        ["Scale", "Example", "Meaningful summaries"],
        ["Nominal", "Province", "Mode and frequencies"],
        ["Ordinal", "Satisfaction band", "Median and mode"],
        ["Interval", "Temperature in °C", "Differences and mean"],
        ["Ratio", "Mass in kg", "Differences, ratios and mean"]
      ]
    },
    {
      title: "Worked classification",
      text: "A bus route number is a code for a route, so it is nominal. A satisfaction rating is ordered but adjacent categories need not be equally spaced, so it is ordinal. For distance in kilometres, zero means no distance and 10 km is twice 5 km, so it is ratio."
    },
    {
      title: "Exam trap and revision",
      text: "A number in a spreadsheet can still label a category. Remember the successive questions: same category? ranked? equal gaps? real zero?"
    }
  ];
  lessons[0].questions = [
    choice("scale", "Which scale describes a province?", ["Nominal", "Ordinal", "Interval", "Ratio"],
      "Nominal", 2),
    choice("summaries",
      "Select both centre measures suitable for ordered satisfaction bands under the module convention.", [
        "Median", "Mode", "Arithmetic mean", "Coefficient of variation"
      ], ["Median", "Mode"], 2),
    {
      id: "survey",
      prompt: "A campus has 1,000 students. A researcher surveys 100 about monthly travel spending.",
      parts: [written("group", "Identify the population and the sample.", 4, "short"), written("measure",
        "Distinguish a population parameter from a sample statistic, using spending as your example.", 4)]
    },
    written("compare",
      "Compare Celsius temperature and mass in kg. Classify both scales and explain what zero means for ratio comparisons.",
      4),
    written("id",
      "A student ID is stored as an integer. Classify it and explain why averaging IDs is inappropriate.", 4)
  ];
  lessons[1].sections.splice(2, 0, {
    title: "Change the outlier",
    text: "Increase the last value and compare the mean with the median.",
    simulation: "outlier"
  });
  lessons[2].sections[1].mathLayout = "sample-variance";
  const checks = [
    number("median", "Enter the median of 3, 4, 4, 5 and 39.", 4),
    number("variance", "Enter the sample variance of 2, 4 and 6.", 4),
    number("index", "For A = [[2,4,6],[8,10,12]], enter the value at A[1,1].", 10),
    choice("axis", "Which expression returns one sum per column?", ["A.sum(axis=0)", "A.sum(axis=1)",
      "A.sum()"
    ], "A.sum(axis=0)"),
    number("union", "If P(A)=0.4, P(B)=0.3 and P(A∩B)=0.1, enter the union probability.", 0.6),
    choice("events", "Which equality is required for independence?", ["P(A∩B)=0", "P(A∩B)=P(A)P(B)",
      "P(A)=P(B)"
    ], "P(A∩B)=P(A)P(B)"),
    number("rate", "At 12 calls per hour, enter λ for 15 minutes.", 3),
    number("se", "For s=12 and n=36, enter the standard error.", 2),
    choice("width", "At fixed n and s, what happens when confidence rises from 95% to 99%?", [
      "The interval widens.", "The interval narrows.", "The interval stays fixed."
    ], "The interval widens."),
    number("ratio", "Enter F when MSB=21 and MSW=3.", 7),
    choice("shape", "What should you inspect before interpreting Pearson’s r?", ["The scatterplot",
      "Only the two means", "Only the sample size"
    ], "The scatterplot"),
    number("rsquared", "In simple linear regression with intercept, enter R² for r=−0.60 as a proportion.",
      0.36),
    number("df",
      "In a test of Pearson correlation based on 16 independent pairs, enter the degrees of freedom.", 14)
  ];
  checks.forEach((q, i) => lessons[i + 1].questions.unshift(q));
  const picks = [0, 1, 2, 3, 5, 7, 9, 10, 11, 13];
  const mocks = ["Calculations", "Python"].map((label, i) => ({
    id: i ? "python" : "calculations",
    title: "Mock examination · " + label,
    questions: picks.map((n, j) => written("task" + (j + 1), i ? data[n][7] : data[n][6], 10, i ?
      "programming" : "calculation"))
  }));
  return {
    schema: "folio-pack-v1",
    subject: "SDS600 · Statistics for Data Science",
    format: "Fourteen lessons across five chapters. Two 100-mark tutor-created practice mocks cover calculations and Python. Written methods and code can be exported for marking.",
    sources: [
      ["SDS600 Exam Study Guide", "Teaching content, formulas and chapter scope"],
      ["Practice Question Bank", "Exam scenarios and question formats"],
      ["Practice Test 1 · Calculations", "Worked mathematical methods"],
      ["Practice Test 1 · Memorandum", "Method and follow-through marks"],
      ["Practice Test 2 · Python", "Code completion, debugging and writing code"],
      ["Practice Test 2 · Memorandum", "Equivalent correct code and marking criteria"]
    ],
    lessons,
    mocks
  };
})();
