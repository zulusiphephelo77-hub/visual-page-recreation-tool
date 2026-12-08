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
// Register names at startup, but construct complete course copies only on access.
// Enumerable getters retain the existing packs lookup and iteration contract.
const packs={};
for(const mode of Object.keys(labels)){
 let cached;
 Object.defineProperty(packs,mode,{enumerable:true,get(){
  if(cached)return cached;
  const p=structuredClone(SDS600Expanded);p.subject="SDS600 · "+labels[mode];p.format="Independent versioned practice mode. Your original v2 assessment drafts and attempts stay in the original room. All bundled questions work offline.";p.lessons.forEach((l,i)=>{l.questions=mode==="mcq"?choices[i]:l.questions.filter(q=>mode==="python"?q.type==="programming":q.type!=="programming");if(mode==="python"&&!l.questions.length)l.questions=[{id:"python-v1",prompt:"Write NumPy code to store parcel masses [2,4,6], print their shape and mean, and explain why the mean of parcel IDs is not meaningful.",marks:6,type:"programming",model:"import numpy as np\\nx=np.array([2,4,6]); print(x.shape,x.mean()) # (3,) 4.0. 2 array, 1 shape, 1 mean, 2 label reasoning."}];});p.mocks=mode==="mcq"?[{id:"mcq-v1-review",title:"Comprehensive MCQ revision",questions:choices.flatMap((qs,i)=>qs.map(q=>({...q,id:"l"+i+"-"+q.id})))}]:[p.mocks[mode==="math"?0:1]];cached=p;
  return cached;
 }});
}
return {packs,labels,choices};})();


// New training version: keep earlier rooms and assessment identities untouched.
// All conceptual work is single-choice; written fields are strictly practical.
let sds600TrainingCache;
function getSDS600Training(){
 if(sds600TrainingCache)return sds600TrainingCache;
 const p=structuredClone(SDS600Expanded);
 p.subject="SDS600 · Statistics for Data Science";
 p.format="Your statistics study folder: 14 lessons, locally marked theory MCQs, written calculations and practical Python. Two full-format exam simulations are separate from training. Earlier attempts remain in the archive.";
 p.training=true;
 const extra=[
  [["Which symbol denotes population standard deviation?","σ","s","x̄","n","σ is the population SD; s estimates it from a sample."],["Why are rating categories not necessarily interval data?","Their gaps need not be equal","They always have equal gaps","They have a true zero","They lack order","Ordinal scales provide order but do not guarantee equal distances."]],
  [["For a dataset with two equally most frequent values, what is true?","It has two modes","There is always exactly one mode","The mean is the only mode","The median is undefined","A distribution can be bimodal."],["Which statistic describes the distance between the minimum and maximum?","Range","Median","Mode","Mean","Range equals maximum minus minimum."]],
  [["Why square deviations in variance?","Prevent cancellation and measure spread","Make every value smaller","Remove outliers","Convert the data to ranks","Signed deviations around the mean sum to zero; squares preserve magnitude."],["When is a CV comparison inappropriate?","Mean close to zero or arbitrary-zero scale","Positive ratio-scale values","Measurements in different units with positive means","Two positive delivery times","CV depends on a meaningful nonzero mean."]],
  [["How does shape (4,) differ from (4,1)?","One-dimensional vector versus two-dimensional column","Both have two axes","Both are four rows of four","The first is a scalar","The tuple length gives the number of axes."],["A matrix of shape (1470,4) with observations as rows has","1470 observations and 4 variables","4 observations and 1470 variables","1470 variables only","4 total entries","Rows are observations, columns are variables."]],
  [["What happens with Y=X followed by Y[0,0]=99?","X is also changed","X is guaranteed unchanged","Y becomes a copy","X becomes a vector","Assignment aliases the same NumPy object."],["For equal-shaped matrices, X*Y computes","Elementwise products","Matrix dot product","Transpose","Row sums","The @ operator performs matrix multiplication."]],
  [["Which probability describes A given B?","Restrict attention to B and count A within it","Restrict attention to A and count B","Add both marginal probabilities","Subtract both marginals","B is the conditional denominator."],["What is counted by an inclusive union?","A only, B only and both","Only A and only B","Only both","Neither event","Inclusive or includes the overlap once."]],
  [["If P(A)=0, what does the independence product test show?","A is independent of any B by the product rule","A is dependent on every B","P(A|B) is always undefined","A and B must be identical","P(A∩B)=0=P(A)P(B); conditioning on A is undefined."],["What can explain unequal observed conditional proportions without causation?","A confounding variable","The product rule proves causation","Identical groups necessarily","A zero sample size","Association can arise from other variables."]],
  [["Which expression gives P(X<4)?","poisson.cdf(3,lam)","poisson.cdf(4,lam)","poisson.sf(3,lam)","poisson.pmf(4,lam)","A count strictly below four is at most three."],["What is λ for a Poisson count?","Expected events in the specified interval","Probability of exactly one event","Always the hourly rate","Maximum possible count","Scale the rate to the relevant time or space interval."]],
  [["Why does t have heavier tails for small samples?","Population SD is estimated from the sample","The sample mean is always biased","The variance is zero","Sample size is infinite","Estimating SD adds uncertainty to the standardized mean."],["What does standard error of the mean measure?","Variability of sample means","Spread of individual observations","The population size","Maximum sample value","SE estimates typical sampling variation of the mean."]],
  [["What does t.interval(.95,df=n-1,loc=m,scale=se) return?","Two confidence limits for the mean","The raw sample minimum and maximum","The sample variance","The probability of an individual value","The t interval uses location m and standard error se."],["Which sample condition matters for a small-sample t interval?","Approximately normal population without serious outliers","Nominal observations","A fixed maximum count","Exactly equal observations","Independent representative sampling and approximate normality support inference."]],
  [["What is the grand mean when group sizes differ?","Mean of all observations, weighted by group sizes","Unweighted mean of group means always","Largest group mean","Sum of group variances","Each observation gets equal weight."],["Why not perform several unadjusted pairwise t tests?","Familywise Type I error increases","They always give identical p-values","ANOVA requires equal means","All tests become independent","Multiple tests increase the chance of at least one false rejection."]],
  [["Which paired-data condition is important for Pearson inference?","Independent pairs and approximately linear association","Independent x and y values within every pair","Categorical labels only","Exactly equal x values","Pearson uses paired numerical observations; inference also needs distributional assumptions."],["Can Pearson r near zero coexist with a strong relationship?","Yes, if the relationship is nonlinear","No, r detects every relationship","Only if all y values are constant","Only when r is undefined","A symmetric curved relationship may have little linear correlation."]],
  [["The fitted regression line with an intercept passes through","(x̄,ȳ)","(0,0) always","(sx,sy)","(1,1) always","The least-squares intercept is ȳ−b x̄."],["If R²=.36 in simple regression, what remains unexplained?","64% of observed y variation","36%","6%","100%","1−.36=.64; this does not identify causes."]],
  [["Why is the usual Pearson t formula singular when |r|=1?","The denominator 1−r² is zero","n−2 is always zero","The sample mean is negative","The slope must be zero","Perfect sample correlation gives a zero denominator."],["A statistically significant Pearson result establishes","Evidence of nonzero population linear correlation under assumptions","Proof that x causes y","All points are on the line","A guaranteed large effect","Significance and effect size are distinct; correlation does not prove causation."]]
 ];
 const practical=[
 [null,["Store parcel masses [2,4,6] in a NumPy array; print its shape and mean.","import numpy as np\nx=np.array([2,4,6])\nprint(x.shape,x.mean()) # (3,) 4.0"]],
 [["For 5,8,8,11,12,40 calculate mean, median, mode and range.","Sum 84, mean 14; median (8+11)/2=9.5; mode 8; range 40−5=35."],["Use NumPy and pandas to print mean, median and all modes for [5,8,8,11,12,40].","import numpy as np\nimport pandas as pd\nx=np.array([5,8,8,11,12,40])\nprint(x.mean(),np.median(x),pd.Series(x).mode().tolist()) # 14.0 9.5 [8]"]],
 [["For [4,6,8,10,12] show deviations, sample variance, SD, CV and population variance.","Mean 8; deviations −4,−2,0,2,4; squares sum 40; sample variance 10; SD √10≈3.1623; CV≈39.53%; population variance 8."],["Write NumPy code to print sample variance, sample SD and percentage CV for [4,6,8,10,12].","import numpy as np\nx=np.array([4,6,8,10,12])\nprint(x.var(ddof=1),x.std(ddof=1),100*x.std(ddof=1)/x.mean())"]],
 [null,["Construct X=[[2,10,20],[3,30,40],[5,50,60]] and print the first two rows and final column.","import numpy as np\nX=np.array([[2,10,20],[3,30,40],[5,50,60]])\nprint(X[:2,:],X[:,-1])"]],
 [["For X=[[1,4],[2,5],[3,6]], w=[2,3], calculate row sums, column means, transpose and X@w.","Rows [5,7,9]; columns [2,5]; transpose [[1,2,3],[4,5,6]]; product [14,19,24]."],["Create X=[[1,4],[2,5],[3,6]], copy it into Y and add 10 to column index 1 of Y without modifying X.","import numpy as np\nX=np.array([[1,4],[2,5],[3,6]])\nY=X.copy(); Y[:,1]+=10\nprint(X,Y)"]],
 [["250 customers: A=100, B=75, both=30. Calculate four disjoint counts, union, neither and both conditional probabilities.","A only 70; B only 45; both 30; neither 105; union 145/250=.58; neither=.42; P(A|B)=30/75=.4; P(B|A)=30/100=.3."],["Using those counts, write Python to print union and both conditional probabilities; guard against zero denominators.","A,B,AB,N=100,75,30,250\nprint((A+B-AB)/N, AB/B if B else None, AB/A if A else None)"]],
 [["Given P(A)=.4, P(B)=.5, P(A∩B)=.2, calculate product, union and both conditional probabilities.","Product .2; union .7; P(A|B)=.4; P(B|A)=.5."],["Write Python to compute the product and union from .4,.5,.2, and print whether product equals intersection using math.isclose.","from math import isclose\na,b,ab=.4,.5,.2\nprint(a*b,a+b-ab,isclose(a*b,ab))"]],
 [["Calls average 4/hour. Calculate P(X=2), P(X≤2), P(X≥3) in one hour and P(no calls in 15 minutes).","λ=4: pmf(2)=8e⁻⁴≈.1465; cdf(2)=13e⁻⁴≈.2381; P(X≥3)≈.7619; λ15=1, P(0)=e⁻¹≈.3679."],["Use SciPy to print the four probabilities in the calculation above (λ=4/hour, λ15=1).","from scipy import stats\nprint(stats.poisson.pmf(2,4),stats.poisson.cdf(2,4),stats.poisson.sf(2,4),stats.poisson.pmf(0,1))"]],
 [["n=25, s=15, t*=2.064. Calculate SE, df and ME; calculate SE again at n=100.","SE=15/5=3; df=24; ME=6.192; new SE=15/10=1.5."],["Write NumPy and SciPy code to calculate SE and 95% t margin for n=25,s=15.","import numpy as np\nfrom scipy import stats\nn,s=25,15\nse=s/np.sqrt(n); t=stats.t.ppf(.975,n-1)\nprint(se,t*se)"]],
 [["n=12, mean=72,s=9. Calculate 90% and 99% t intervals with critical values 1.796 and 3.106.","SE=9/√12≈2.5981; 90% ME≈4.6662, CI≈(67.33,76.67); 99% ME≈8.0696, CI≈(63.93,80.07)."],["Write ci_report(data,conf) returning lower and upper t bounds, then call it for [4,6,7,8,9,10] at .95.","import numpy as np\nfrom scipy import stats\ndef ci_report(data,conf):\n    x=np.asarray(data); n=len(x)\n    return stats.t.interval(conf,n-1,loc=x.mean(),scale=x.std(ddof=1)/np.sqrt(n))\nprint(ci_report([4,6,7,8,9,10],.95))"]],
 [["A=[2,3,4], B=[5,6,7], C=[3,4,5]. Calculate means, grand mean, SSB, SSW, df, MSB, MSW and F.","Means 3,6,4; grand 13/3; SSB=14; SSW=6; df 2,6; MSB=7; MSW=1; F=7."],["Compute manual F and SciPy f_oneway for A=[2,3,4], B=[5,6,7], C=[3,4,5].","import numpy as np\nfrom scipy import stats\ng=[np.array(v) for v in [[2,3,4],[5,6,7],[3,4,5]]]\nm=np.concatenate(g).mean(); k=len(g); N=sum(map(len,g))\nssb=sum(len(v)*(v.mean()-m)**2 for v in g)\nssw=sum(((v-v.mean())**2).sum() for v in g)\nprint((ssb/(k-1))/(ssw/(N-k)),stats.f_oneway(*g))"]],
 [["For x=[1,2,3,4,5], y=[3,5,4,8,9], calculate Pearson r using a five-column table.","Σx=15, Σy=29, Σx²=55, Σy²=195, Σxy=102; r=(510−435)/√((275−225)(975−841))=75/√6700≈.9163."],["Write Python to compute Pearson r,p and plot x=[1,2,3,4,5], y=[3,5,4,8,9].","from scipy import stats\nimport matplotlib.pyplot as plt\nx=[1,2,3,4,5]; y=[3,5,4,8,9]\nprint(stats.pearsonr(x,y)); plt.scatter(x,y); plt.show()"]],
 [["r=−.8, x̄=10,ȳ=50,sx=2,sy=5. Calculate R², slope, intercept and prediction at x=11.","R²=.64; b=−.8×5/2=−2; a=50−(−2×10)=70; ŷ=48."],["Use scipy.stats.linregress for x=[1,2,3,4], y=[8,6,7,3]; print R² and prediction at 2.5.","from scipy import stats\nf=stats.linregress([1,2,3,4],[8,6,7,3])\nprint(f.rvalue**2,f.intercept+f.slope*2.5)"]],
 [["For n=10,r=−.65, calculate the t statistic and degrees of freedom.","df=8; t=−.65√(8/(1−.4225))≈−2.419."],["Write Python to print r,R²,t,df,p for x=[1,2,3,4,5],y=[2,4,5,4,5].","import numpy as np\nfrom scipy import stats\nx=[1,2,3,4,5]; y=[2,4,5,4,5]\nr,p=stats.pearsonr(x,y); df=len(x)-2\nprint(r,r*r,r*np.sqrt(df/(1-r*r)),df,p)"]]
 ];
 p.lessons.forEach((l,i)=>{
  l.id="training-v1-"+l.id;
  const added=extra[i].map(([prompt,correct,a,b,c,model],j)=>{const opts=[correct,a,b,c],shift=(i+j+2)%4;return {id:"theory-v1-"+(j+1),prompt,type:"single",options:opts.slice(shift).concat(opts.slice(0,shift)),correct,model,marks:2,topic:l.title};});
  l.questions=[...structuredClone(SDS600Modes.choices[i]),...added,...practical[i].flatMap((q,j)=>q?[{id:"practical-v1-"+j,type:j?"programming":"calculation",prompt:q[0],model:q[1],marks:j?6:8,topic:l.title}]:[])];
 });
 p.mocks.forEach(m=>{m.title="Full-format simulation · "+m.title;});
 sds600TrainingCache=p;
 return sds600TrainingCache;
}
