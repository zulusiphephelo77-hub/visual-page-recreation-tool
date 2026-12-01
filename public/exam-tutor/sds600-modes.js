"use strict";
const SDS600Modes=(()=>{
const bank=[
  [
    [
      "Which is a population parameter?",
      "True mean of every client",
      "Mean of 80 sampled clients",
      "Number in a sample",
      "Median of surveyed clients",
      "A parameter describes the entire target population; a statistic is calculated from a sample."
    ],
    [
      "Student ID stored as a number is",
      "Nominal",
      "Ordinal",
      "Interval",
      "Ratio",
      "It is an identifier, not a numerical magnitude."
    ],
    [
      "A 1–5 satisfaction band is",
      "Ordinal",
      "Nominal",
      "Interval",
      "Ratio",
      "Order is meaningful; equal gaps are not guaranteed."
    ],
    [
      "Celsius temperature is",
      "Interval",
      "Ratio",
      "Nominal",
      "Ordinal",
      "Differences are meaningful but zero is arbitrary."
    ],
    [
      "Which is a discrete ratio variable?",
      "Number of parcels",
      "Parcel mass",
      "Province",
      "Satisfaction band",
      "Counts have integer values and a meaningful zero."
    ],
    [
      "Which is continuous ratio data?",
      "Distance in km",
      "Calendar year",
      "ID number",
      "Rank",
      "Distance can vary continuously and zero means no distance."
    ]
  ],
  [
    [
      "Mean of 2,3,3,4,18?",
      "6",
      "3",
      "4",
      "30",
      "Sum 30 divided by 5."
    ],
    [
      "Median of 2,4,8,10?",
      "6",
      "4",
      "8",
      "5",
      "Average the middle two: (4+8)/2."
    ],
    [
      "Mode of 2,3,3,7?",
      "3",
      "2",
      "7",
      "3.75",
      "3 appears twice."
    ],
    [
      "Which centre is most resistant to high outliers?",
      "Median",
      "Mean",
      "Range",
      "Variance",
      "Median depends on rank, not magnitude of extreme values."
    ],
    [
      "Mean much greater than median typically suggests",
      "Right skew",
      "Left skew",
      "Perfect symmetry",
      "No spread",
      "A long high-value tail pulls the mean up."
    ],
    [
      "Correct NumPy median call?",
      "np.median(x)",
      "x.median()",
      "np.middle(x)",
      "np.mode(x)",
      "ndarray lacks a median method; use np.median."
    ]
  ],
  [
    [
      "Sample variance denominator?",
      "n−1",
      "n",
      "√n",
      "n−2",
      "Estimating the mean costs one degree of freedom."
    ],
    [
      "For 2,4,6, sample variance is",
      "4",
      "8",
      "2",
      "2.6667",
      "Squared deviations sum 8; divide 2."
    ],
    [
      "If variance is 25 kg², SD is",
      "5 kg",
      "25 kg",
      "625 kg",
      "5 kg²",
      "Take the square root to recover original units."
    ],
    [
      "Mean 50, SD 10: CV is",
      "20%",
      "500%",
      "5%",
      "10%",
      "100×10/50=20%."
    ],
    [
      "Which route is relatively more consistent? A mean 100 SD10, B mean200 SD15.",
      "B",
      "A",
      "Both equal",
      "Cannot compare",
      "CV B=7.5% versus A=10%."
    ],
    [
      "NumPy sample SD?",
      "np.std(x,ddof=1)",
      "np.std(x)",
      "np.var(x,ddof=1)",
      "np.mean(x)",
      "ddof=1 divides squared deviations by n−1."
    ]
  ],
  [
    [
      "Shape of [[1,2,3],[4,5,6]]?",
      "(2,3)",
      "(3,2)",
      "(6,)",
      "(2,)",
      "Two rows and three columns."
    ],
    [
      "For that matrix X, X[1,0] is",
      "4",
      "1",
      "2",
      "5",
      "Zero-based second row, first column."
    ],
    [
      "X[:,1] gives",
      "[2,5]",
      "[1,2,3]",
      "[4,5,6]",
      "[1,4]",
      "Colon selects all rows; column index 1."
    ],
    [
      "X[0:1,:] gives",
      "First row as a matrix",
      "First two rows",
      "First column",
      "Last row",
      "Stop index excluded."
    ],
    [
      "ndim of a vector shape (4,)?",
      "1",
      "2",
      "4",
      "0",
      "One axis."
    ],
    [
      "X[-1,-1] selects",
      "Last row, last column",
      "First element",
      "Whole last row",
      "Whole last column",
      "Negative indices count from end."
    ]
  ],
  [
    [
      "X.mean(axis=0) returns",
      "One mean per column",
      "One mean per row",
      "Scalar",
      "Transpose",
      "Axis 0 collapses rows."
    ],
    [
      "X.sum(axis=1) returns",
      "One sum per row",
      "One sum per column",
      "Matrix inverse",
      "Scalar",
      "Axis 1 collapses columns."
    ],
    [
      "Shape after (4,3) transpose?",
      "(3,4)",
      "(4,3)",
      "(12,)",
      "(3,)",
      "Rows and columns swap."
    ],
    [
      "Independent copy?",
      "Y=X.copy()",
      "Y=X",
      "Y=X[:]",
      "Y=X.T",
      "Basic slicing and transpose can share memory."
    ],
    [
      "(3,2) @ (2,4) gives",
      "(3,4)",
      "(2,2)",
      "(3,2)",
      "(4,3)",
      "Inner dimensions match; outer dimensions remain."
    ],
    [
      "[[1,2],[3,4]] @ [2,3] equals",
      "[8,18]",
      "[2,6]",
      "[3,7]",
      "[5,25]",
      "Dot products 1×2+2×3 and 3×2+4×3."
    ]
  ],
  [
    [
      "P(A)=.5,P(B)=.4,P(both)=.2. Union?",
      "0.7",
      "0.9",
      "0.2",
      "0.3",
      "Add and subtract overlap once."
    ],
    [
      "P(neither) for union .7?",
      "0.3",
      "0.7",
      "0.2",
      "1.7",
      "Complement 1−.7."
    ],
    [
      "Among 80 A, 20 also B. P(B|A)?",
      "0.25",
      "0.8",
      "0.2",
      "4",
      "Condition denominator is 80."
    ],
    [
      "Which is intersection?",
      "Both A and B",
      "A or B",
      "Neither",
      "Only A",
      "Intersection means co-occurrence."
    ],
    [
      "P(A|B) requires",
      "P(B)>0",
      "P(A)>0 only",
      "P(A)=P(B)",
      "Disjoint events",
      "Cannot condition on zero-probability B in this formula."
    ],
    [
      "P(A|B) generally equals",
      "P(A∩B)/P(B)",
      "P(A∩B)/P(A)",
      "P(A)+P(B)",
      "P(A)P(B)",
      "Denominator is the condition B."
    ]
  ],
  [
    [
      "Independent events satisfy",
      "P(A∩B)=P(A)P(B)",
      "P(A∩B)=0 always",
      "P(A)=P(B)",
      "P(A∪B)=1",
      "Product rule."
    ],
    [
      "Positive-probability disjoint events are",
      "Dependent",
      "Independent",
      "Always identical",
      "Impossible individually",
      "Intersection zero, product positive."
    ],
    [
      "If .4×.5=.2 and P(both)=.2, events are",
      "Independent",
      "Mutually exclusive",
      "Impossible",
      "Certainly causal",
      "Product equals intersection."
    ],
    [
      "For independent A=.2,B=.4, P(A|B)?",
      "0.2",
      "0.4",
      "0.08",
      "0.6",
      "Knowing B does not change A."
    ],
    [
      "If events are mutually exclusive, P(A∪B) is",
      "P(A)+P(B)",
      "P(A)P(B)",
      "0",
      "P(A)−P(B)",
      "Overlap is zero."
    ],
    [
      "Different overtime attrition rates indicate",
      "Association, not necessarily causation",
      "Overtime definitely causes attrition",
      "Independence",
      "A population test has passed",
      "Conditional probabilities differ; confounding may exist."
    ]
  ],
  [
    [
      "6 calls/hour, λ in 30 min?",
      "3",
      "6",
      "12",
      "180",
      "6×30/60."
    ],
    [
      "Poisson mean and variance equal",
      "λ",
      "λ²",
      "√λ",
      "1/λ",
      "Both equal the interval rate."
    ],
    [
      "P(X=0) with λ=2?",
      "0.1353",
      "0.8647",
      "0.2707",
      "0",
      "e⁻²."
    ],
    [
      "At most 3 uses",
      "poisson.cdf(3,lam)",
      "poisson.pmf(3,lam)",
      "poisson.sf(3,lam)",
      "poisson.cdf(2,lam)",
      "CDF includes 3."
    ],
    [
      "At least 3 uses",
      "poisson.sf(2,lam)",
      "poisson.sf(3,lam)",
      "poisson.cdf(3,lam)",
      "poisson.pmf(3,lam)",
      "Complement of X≤2."
    ],
    [
      "Which violates the Poisson model?",
      "Fixed maximum jobs per day",
      "Stable average rate",
      "Independent arrivals",
      "Count over an interval",
      "Poisson has no fixed finite upper bound."
    ]
  ],
  [
    [
      "s=12,n=36: SE?",
      "2",
      "12",
      "0.3333",
      "6",
      "12/√36."
    ],
    [
      "Quadrupling n at fixed SD makes SE",
      "Half",
      "Double",
      "Quarter",
      "Unchanged",
      "Square root scaling."
    ],
    [
      "CLT concerns distribution of",
      "Sample means",
      "All individual observations",
      "Sample labels",
      "Population IDs",
      "Sampling distribution of means approaches normal under conditions."
    ],
    [
      "Unknown σ, small normal sample: distribution?",
      "t",
      "Poisson",
      "Binomial",
      "Uniform",
      "Use sample SD and t."
    ],
    [
      "df for t mean interval n=16?",
      "15",
      "16",
      "14",
      "2",
      "df=n−1."
    ],
    [
      "ME equals",
      "t*×SE",
      "t*×s",
      "SE/t*",
      "x̄×s",
      "Margin equals critical value times standard error."
    ]
  ],
  [
    [
      "Two-sided 95% t quantile?",
      "0.975",
      "0.95",
      "0.05",
      "0.025",
      "Upper quantile leaves 2.5% tail."
    ],
    [
      "x̄=50, SE=2,t*=2: interval?",
      "(46,54)",
      "(48,52)",
      "(0,100)",
      "(49,51)",
      "ME=4."
    ],
    [
      "99% vs 95% confidence, fixed n and s?",
      "Wider",
      "Narrower",
      "Same",
      "Always zero",
      "Higher critical value."
    ],
    [
      "Correct interpretation of 95% CI?",
      "Method captures true mean in about 95% of repeated samples",
      "95% of data within bounds",
      "μ changes between samples",
      "95% probability fixed μ lies here",
      "Frequentist confidence refers to the procedure."
    ],
    [
      "Known population SD usually uses",
      "z critical value",
      "t always",
      "F",
      "Poisson",
      "Known σ permits z under normal/CLT conditions."
    ],
    [
      "CI width is",
      "2×ME",
      "ME",
      "SE",
      "2×x̄",
      "Upper minus lower."
    ]
  ],
  [
    [
      "ANOVA null hypothesis?",
      "All population group means equal",
      "All means different",
      "At least one differs",
      "All variances zero",
      "H₀ equality."
    ],
    [
      "ANOVA alternative?",
      "At least one mean differs",
      "Every mean differs",
      "All equal",
      "No variation",
      "Rejecting equality does not identify pairs."
    ],
    [
      "k=3,N=12: df within?",
      "9",
      "11",
      "2",
      "12",
      "N−k."
    ],
    [
      "MSB=18,MSW=3: F?",
      "6",
      "15",
      "54",
      "0.1667",
      "MSB/MSW."
    ],
    [
      "p=.019 at α=.05?",
      "Reject H₀",
      "Accept H₀",
      "Fail to reject H₀",
      "All groups differ",
      "p<α; evidence at least one differs."
    ],
    [
      "Which finds differing pairs after significant ANOVA?",
      "Tukey HSD",
      "Levene",
      "Median",
      "Poisson",
      "Tukey is post-hoc; Levene checks variances."
    ],
    [
      "SSB=14,SSW=6: SST?",
      "20",
      "8",
      "84",
      "14",
      "Total decomposes into between plus within."
    ],
    [
      "Which is an ANOVA assumption?",
      "Independent observations and similar group variances",
      "All observations identical",
      "All groups same size",
      "Categorical response",
      "Also approximate normality within each group."
    ]
  ],
  [
    [
      "Pearson r measures",
      "Linear association direction and strength",
      "Causation",
      "Difference in means",
      "Any nonlinear relationship",
      "Pearson measures linear association."
    ],
    [
      "r=−.92 indicates",
      "Very strong negative",
      "Weak positive",
      "Strong positive",
      "No association",
      "Sign gives direction, magnitude strength."
    ],
    [
      "What inspect first?",
      "Scatterplot",
      "Only sample mean",
      "Only p-value",
      "Only sample size",
      "Look for curve and influential outliers."
    ],
    [
      "Constant x gives r",
      "Undefined",
      "0 always",
      "1",
      "−1",
      "Zero SD makes denominator zero."
    ],
    [
      "Five-column table includes",
      "x,y,x²,y²,xy",
      "x,y,x³,y³,n",
      "x,y,z,a,b",
      "x only",
      "Computational formula uses these sums."
    ],
    [
      "Anscombe quartet demonstrates",
      "Similar summaries can mask different patterns",
      "Same scatterplots always",
      "Correlation proves causality",
      "r is always 0",
      "Plots reveal structure summary statistics can miss."
    ]
  ],
  [
    [
      "r=−.8: R²?",
      "0.64",
      "−0.64",
      "1.6",
      "−1.6",
      "Square r."
    ],
    [
      "R²=.64 means",
      "64% of observed y variation explained by fitted line",
      "64% of y caused by x",
      "64% of points on line",
      "r=.64 always",
      "Simple regression with intercept."
    ],
    [
      "ŷ=10+3x at x=4?",
      "22",
      "13",
      "40",
      "7",
      "Substitute x."
    ],
    [
      "Slope b=−2 means",
      "Predicted y decreases 2 per unit x",
      "Intercept −2",
      "y always −2",
      "x decreases 2 per unit y",
      "Slope is predicted change in response."
    ],
    [
      "b=r sy/sx; r=.5,sy=8,sx=2?",
      "2",
      "0.125",
      "4",
      "8",
      "Multiply .5×8/2."
    ],
    [
      "Predicting beyond observed x range is",
      "Extrapolation",
      "Interpolation",
      "Variance",
      "Independence",
      "Outside range predictions may be unreliable."
    ]
  ],
  [
    [
      "Null for Pearson population correlation?",
      "ρ=0",
      "r=1",
      "ρ≠0",
      "μ=0",
      "Test population linear correlation."
    ],
    [
      "n=12: df?",
      "10",
      "11",
      "12",
      "2",
      "n−2."
    ],
    [
      "Two-sided decision uses",
      "|t| compared with positive critical t",
      "t>0 only",
      "r²>1",
      "p>α rejects",
      "Both signs can be significant."
    ],
    [
      "r=.6,n=10: t approximately",
      "2.121",
      "0.6",
      "8",
      "3.75",
      "r√[(n−2)/(1−r²)]."
    ],
    [
      "If p=.12 at .05, conclude",
      "Fail to reject H₀",
      "Accept H₀ as true",
      "Reject H₀",
      "Prove causation",
      "Insufficient evidence, not proof of zero."
    ],
    [
      "For fixed nonzero r, increasing n generally",
      "Increases |t|",
      "Decreases |t|",
      "Makes r zero",
      "Makes df one",
      "More pairs increase test statistic magnitude."
    ]
  ]
];
const labels={mcq:"MCQ quick revision",math:"Mathematics calculations",python:"Python programming"};
const choices=bank.map((qs,i)=>qs.map(([prompt,correct,...rest],j)=>{const model=rest.pop();const options=[correct,...rest];const shift=(i+j)%options.length;return {id:"mcq-v1-"+(j+1),prompt,correct,options:options.slice(shift).concat(options.slice(0,shift)),model,marks:1,type:"single",topic:SDS600Expanded.lessons[i].title};}));
const packs={};for(const mode of Object.keys(labels)){const p=structuredClone(SDS600Expanded);p.subject="SDS600 · "+labels[mode];p.format="Independent versioned practice mode. Your original v2 assessment drafts and attempts stay in the original room. All bundled questions work offline.";p.lessons.forEach((l,i)=>{l.questions=mode==="mcq"?choices[i]:l.questions.filter(q=>mode==="python"?q.type==="programming":q.type!=="programming");if(mode==="python"&&!l.questions.length)l.questions=[{id:"python-v1",prompt:"Write NumPy code to store parcel masses [2,4,6], print their shape and mean, and explain why the mean of parcel IDs is not meaningful.",marks:6,type:"programming",model:"import numpy as np\\nx=np.array([2,4,6]); print(x.shape,x.mean()) # (3,) 4.0. 2 array, 1 shape, 1 mean, 2 label reasoning."}];});p.mocks=mode==="mcq"?[{id:"mcq-v1-review",title:"Comprehensive MCQ revision",questions:choices.flatMap((qs,i)=>qs.map(q=>({...q,id:"l"+i+"-"+q.id})))}]:[p.mocks[mode==="math"?0:1]];packs[mode]=p;}return {packs,labels,choices};})();
