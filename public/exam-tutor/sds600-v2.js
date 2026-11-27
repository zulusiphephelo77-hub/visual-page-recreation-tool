"use strict";
// Expanded, separately versioned study room. Original pack and answer keys remain unchanged.
const SDS600Expanded = (() => {
const rows = [
  [
    "Classification and populations",
    "Population is the target group, not necessarily the group in the spreadsheet. A sample statistic estimates a population parameter. First decide whether values are labels or measured quantities; then ask order, equal gaps, and meaningful zero. Counts are discrete; measurements can be continuous even if rounded.",
    "A clinic has 6000 clients and samples 80. N=6000, n=80; μ is unknown population mean order value, x̄ is the observed sample mean.",
    "Nominal: region, mode only; ordinal: stars, median or mode; interval: Celsius and calendar year, mean/median/mode; ratio: Rand and distance, all centres and meaningful ratios.",
    "A numeric code is not quantitative. 40°C is not twice 20°C; R2000 is twice R1000.",
    "Classify region, 1–5 stars, count of parcels, parcel mass and opening year by type and scale; justify each.",
    "Explain population, sample, statistic and parameter for 6000 clients, 80 sampled; give notation for mean, SD and variance.",
    "Explain why a mean of satisfaction ranks is not generally valid and why zero matters."
  ],
  [
    "Centre and skew",
    "Mean is a balance point, median is a middle rank and mode is a frequency maximum. Sort first. Odd n: middle position (n+1)/2; even n: mean of the two middle numerical observations. A dataset may have several modes or no unique mode. A long tail can pull the mean away from the median.",
    "Guide example: sorted 6,8,8,10,18; sum 50, n=5, mean 10, median 8, mode 8, range 12. IBM mean $6503, median $4919: high incomes pull the mean up; median is preferable.",
    "import numpy as np\nimport pandas as pd\nx = np.array([6,8,8,10,18])\nprint(x.mean(), np.median(x), pd.Series(x).mode().tolist())\n# 10.0 8.0 [8]",
    "Mean > median is a useful skew clue, not a universal proof of shape. Do not average nominal labels or use x.median() on ndarray.",
    "For 5,8,8,11,12,40 compute mean, sorted median, mode and range; explain typical value and skew.",
    "Write NumPy and pandas code to find mean, median and all modes of [5,8,8,11,12,40].",
    "Compare left and right skew; explain which centre is resistant to outliers."
  ],
  [
    "Spread and relative variability",
    "Variance uses squared deviations so positive and negative deviations cannot cancel. Sample deviations sum to zero because x̄ was estimated; Bessel correction divides by n−1. SD is in original units; CV measures relative spread on a meaningful positive ratio scale.",
    "Guide: 6,8,8,10,18 gives x̄=10, squared deviations 16,4,4,0,64; sum 88; s²=22; s=4.690; CV=46.90%; population variance=17.6. Bank Q4: 95/850=11.18%, 110/1320=8.33%; B is relatively more consistent.",
    "import numpy as np\nx=np.array([6,8,8,10,18])\nprint(x.var(ddof=1),x.std(ddof=1),100*x.std(ddof=1)/x.mean(),x.var())",
    "Default ddof=0 divides by n; CV is SD/mean, not reverse. Avoid CV at zero or near-zero mean and on arbitrary-zero scales.",
    "For sample [4,6,8,10,12], build deviations table, calculate s², s, CV and population variance; state units.",
    "Debug np.var(x) and cv=x.mean()/x.std()*100 for a sample; explain n−1.",
    "Compare routes with means 900 and 1500 and SDs 90 and 120 using CV."
  ],
  [
    "Arrays, shapes and indexing",
    "A vector has one axis and shape (n,); a matrix has two axes, shape (rows,columns). Each row represents an observation and columns represent variables. Python indices start at zero and slicing excludes the stop index.",
    "For X=[[2,10,20],[3,30,40],[5,50,60]], X.shape=(3,3), X.ndim=2, X[1,2]=40, X[:,1]=[10,30,50], X[0:2,:] contains first two rows. IBM matrix (1470,4) has 1470 observations and 4 variables.",
    "import numpy as np\nX=np.array([[2,10,20],[3,30,40],[5,50,60]])\nprint(X.shape,X.ndim,X[1,2],X[:,1],X[0:2,:])",
    "X[1] is a row, not column. A vector shape (3,) differs from (3,1).",
    "For X=[[2,10,20],[3,30,40],[5,50,60]], state shape, ndim, X[-1,0], X[:,2], X[1:3,:].",
    "Write code to construct that matrix and extract first two rows and final column.",
    "Explain (1470,4) versus (4,1470) and (4,) versus (4,1)."
  ],
  [
    "Matrix operations",
    "axis=0 reduces rows; axis=1 reduces columns. Transpose swaps axes. An alias is the same object; a basic slice and transpose usually share memory. Copy before editing. Matrix product uses row-column dot products; elementwise multiplication pairs broadcast-compatible elements.",
    "For X=[[2,10,20],[3,30,40],[5,50,60]], column means=[10/3,30,40]; row sums=[32,73,115]; X@[0,1,1]=[30,70,110]. X.T rows are [2,3,5],[10,30,50],[20,40,60].",
    "import numpy as np\nX=np.array([[2,10,20],[3,30,40],[5,50,60]])\nprint(X.mean(axis=0),X.sum(axis=1),X@np.array([0,1,1]))\nY=X.copy(); Y[:,2]+=5\nprint(X[:,2],Y[:,2],X.T.shape)",
    "Y=X is not a copy; axis=0 gives columns, not rows. @ requires matching inner dimensions.",
    "Calculate row sums, column means, transpose and matrix-vector product for X=[[1,4],[2,5],[3,6]], w=[2,3].",
    "Write code to add 10 to column 1 without changing X; explain alias versus view versus copy.",
    "Explain @ versus * and result shapes for (3,2) @ (2,4)."
  ],
  [
    "Union and conditional probability",
    "For equally likely outcomes, probability is favourable count divided by total. Intersection means both, inclusive union means at least one, complement means not. Conditional probability changes the denominator to the given event, which must have positive probability.",
    "200 customers: A=80, B=60, both=20. A only=60, B only=40, both=20, neither=80. Union=120/200=.6; P(A|B)=20/60=.3333; P(B|A)=20/80=.25. IBM overtime attrition 30.5% versus 10.4% uses separate subgroups.",
    "A,B,AB,N=80,60,20,200\nprint((A+B-AB)/N, AB/B, AB/A,1-(A+B-AB)/N)",
    "Subtract overlap exactly once. P(A|B) is not P(B|A). Do not use total N as conditional denominator.",
    "Among 250 customers 100 use A, 75 use B, 30 use both. Draw a four-region table and compute marginal, intersection, union, neither and both conditional probabilities.",
    "Write arithmetic Python using the 250-customer counts; guard against a zero conditional denominator.",
    "Explain inclusive or, intersection, complement, and why reversing the condition changes the result."
  ],
  [
    "Independence versus exclusivity",
    "Independent events do not change each other's probability; test the product rule P(A∩B)=P(A)P(B), valid even if a marginal is zero. Mutually exclusive events cannot co-occur. Positive-probability disjoint events are necessarily dependent.",
    "P(A)=.6, P(B)=.5, overlap=.3: independent. If overlap=.2, dependent. A draw of one ticket cannot be red and blue; with probabilities .4 and .3 the product .12 is not zero.",
    "from math import isclose\npa,pb,pab=.6,.5,.3\nprint(isclose(pa*pb,pab)) # True",
    "Difference in observed sample proportions is evidence of association, not by itself a formal population significance test. Never assume independent simply because events differ.",
    "Given P(A)=.4, P(B)=.5 and P(A∩B)=.2, test independence and compute union and both conditionals.",
    "For disjoint events with probabilities .3 and .4, find union and explain why independent is impossible.",
    "Explain the IBM attrition comparison and why association does not prove a causal effect."
  ],
  [
    "Poisson counts",
    "Poisson models a count over a fixed time or space interval with independent occurrences, constant average rate, events occurring singly and no fixed upper count limit. λ is expected count in that interval, not an arbitrary probability; mean and variance equal λ.",
    "Guide λ=2: P(3)=e⁻²×8/6=.1804; P(≤2)=e⁻²(1+2+2)=.6767; P(≥1)=1−e⁻²=.8647. Six calls/hour means λ=3 per 30 min; P(0)=.0498.",
    "from scipy import stats\nlam=2\nprint(stats.poisson.pmf(3,lam),stats.poisson.cdf(2,lam),stats.poisson.sf(2,lam))\nprint(stats.poisson.pmf(0,6*30/60))",
    "pmf(k,lam) exact; cdf(k,lam) at most; sf(k,lam) more than k; at least k uses sf(k−1). A fixed capacity violates model.",
    "A help desk receives 4 calls/hour. State conditions; calculate P(exactly 2), P(at most 2), P(at least 3), P(no calls in 15 min), P(more than 6 in 2 hours).",
    "Write SciPy code for the same five probabilities and explain argument order.",
    "Explain why a fixed daily cap violates Poisson; translate fewer than 4 and at least 4 into cdf/sf expressions."
  ],
  [
    "Sampling and standard error",
    "A point estimate is one sample number. Sampling distribution describes estimates over repeated samples. Under independent sampling with finite variance, the CLT says the mean becomes approximately normal as n grows; it does not make individual observations normal. SE estimates typical variability of the sample mean, not individual spread.",
    "n=16,s=8, SE=8/4=2; df=15; t*=2.131 for 95%, ME=4.262. At n=64 SE=1; quadrupling n halves SE. t has heavier tails than z and approaches it as df increases.",
    "import numpy as np\nfrom scipy import stats\nn,s=16,8\nse=s/np.sqrt(n)\nt=stats.t.ppf(.975,df=n-1)\nprint(se,t,t*se)",
    "ME=t*×SE, not t*×s; df=n−1. Small samples need plausible normality and no serious outliers.",
    "n=25,s=15, t*=2.064. Calculate SE, df and ME; compare SE at n=100.",
    "Explain CLT, point estimate, sampling distribution, SE and SD using client order values.",
    "Explain t versus z and why a 95% two-sided interval uses the .975 quantile."
  ],
  [
    "Confidence intervals",
    "An interval estimates a population mean, not individual observations. With unknown population SD and independent representative sample (approximately normal for small n), use t with n−1 df. Confidence refers to the repeated-sampling procedure, not a posterior probability for a fixed parameter.",
    "Guide: n=16,x̄=52,s=8; df=15, t*=2.131, SE=2, ME=4.262, CI=(47.74,56.26). IBM quoted 95% CI ($4962,$7521); the guide does not supply its sample inputs, so do not reconstruct it from the full-data mean.",
    "from scipy import stats\nimport numpy as np\nn,m,s=16,52,8\nse=s/np.sqrt(n)\nprint(stats.t.interval(.95,df=n-1,loc=m,scale=se))",
    "Higher confidence means wider interval; larger n usually narrower. Not '95% of observations lie inside'. Do not use t.ppf(.95) for a two-sided 95% CI.",
    "n=12, x̄=72,s=9; t* at 90%=1.796 and 99%=3.106. Compute both CIs, interpret 90%, compare widths.",
    "Write a function ci_report(data,conf) with np.std(ddof=1), t.ppf, ME, returned bounds and two calls on [4,6,7,8,9,10].",
    "Explain assumptions, fixed μ versus variable intervals, and effect of sample size."
  ],
  [
    "ANOVA: between and within",
    "One-way ANOVA tests equality of group population means. H₀ all equal; H₁ at least one differs. Between-group variation reflects group mean separation; within-group variation reflects dispersion around each own mean. Weighted grand mean uses all observations. Under H₀ the two mean squares estimate the same variance; F near 1 is compatible, not proof.",
    "Guide A=[4,5,6],B=[7,8,9],C=[5,6,7]. Means 5,8,6; grand=57/9=6.3333. SSB=3(5−6.3333)²+3(8−6.3333)²+3(6−6.3333)²=14; SSW=2+2+2=6; df=(2,6); MSB=7, MSW=1, F=7; F*=5.14, p=.027, reject. IBM F=3.97,p=.019, reject.",
    "import numpy as np\nfrom scipy import stats\ngroups=[[4,5,6],[7,8,9],[5,6,7]]\nall_v=np.concatenate(groups); N,k=len(all_v),len(groups)\ngrand=all_v.mean()\nSSB=sum(len(g)*(np.mean(g)-grand)**2 for g in groups)\nSSW=sum(((np.array(g)-np.mean(g))**2).sum() for g in groups)\nF=(SSB/(k-1))/(SSW/(N-k))\nprint(grand,SSB,SSW,F,stats.f_oneway(*groups),stats.levene(*groups))",
    "Independent observations, approximately normal groups, similar variances (Levene). ANOVA does not identify pairs: Tukey HSD follows. Type I error increases with multiple unadjusted tests; 1−.95³≈14.3% is illustrative under independence. F>1 alone is not significance.",
    "For A=[2,3,4], B=[5,6,7], C=[3,4,5], calculate group and grand means, SSB, SSW, df, MS, F and full table; F*=5.14, conclude in context.",
    "Write NumPy code for manual ANOVA and cross-check with f_oneway, then print the p-based decision.",
    "Explain assumptions, Levene, Tukey, Type I error and why weighted grand mean matters for unequal n."
  ],
  [
    "Pearson correlation",
    "Pearson r measures direction and strength of linear association between two paired numerical variables. Plot the data first: curves may have r near zero and influential outliers can create or destroy association. Require nonconstant variables, independent pairs, approximate linearity; small-sample t inference assumes roughly bivariate normal pairs.",
    "Guide pairs x=[4,6,7,9,11,13,15,18], y=[52,58,63,71,75,83,86,96]. Totals 83,584,1021,44204,6558. Numerator=3992, denominator=√(1279×12576)=4010.57; r=.9954. Benchmarks |r|: <.10 negligible, .10–<.40 weak, .40–<.70 moderate, .70–<.90 strong, ≥.90 very strong.",
    "import numpy as np\nfrom scipy import stats\nx=np.array([4,6,7,9,11,13,15,18]); y=np.array([52,58,63,71,75,83,86,96])\nprint(stats.pearsonr(x,y)) # r ≈ .9954",
    "Anscombe's Quartet has similar summary measures but different scatterplots. Association may be confounded by third variables, reversed causality or coincidence. r is undefined for constant x or y.",
    "For x=[1,2,3,4,5], y=[3,5,4,8,9], build five-column table, calculate r, interpret sign and strength.",
    "Write Python to calculate r and p and plot the paired observations using matplotlib.",
    "Explain all conditions, Anscombe's Quartet, outlier influence and a possible confounding variable."
  ],
  [
    "R² and regression preview",
    "In simple least-squares regression with an intercept, R²=r² measures the fraction of observed variation in y explained by the fitted line. b is predicted change per x unit; a is predicted y at x=0. The line passes through (x̄,ȳ). Use interpolation within the observed range.",
    "Guide example: r=.9953687, R²=.9907589; slope=3992/1279=3.1212; intercept=73−3.1212×10.375=40.6177. At x=10, prediction=71.83%.",
    "import numpy as np\nfrom scipy import stats\nx=np.array([4,6,7,9,11,13,15,18]); y=np.array([52,58,63,71,75,83,86,96])\nr,p=stats.pearsonr(x,y); b=r*y.std(ddof=1)/x.std(ddof=1); a=y.mean()-b*x.mean()\nprint(r*r,b,a,a+b*10)",
    "R² is not 2r and is not a causal percentage. Residual variation is not necessarily explained by known other variables. Intercept may lack practical meaning outside the range.",
    "For r=−.8, x̄=10,ȳ=50,sx=2,sy=5, compute R², slope, intercept and predicted y at x=11; interpret each.",
    "Use np.array and stats.linregress on x=[1,2,3,4], y=[8,6,7,3]; calculate R² and prediction at x=2.5.",
    "Explain interpolation, extrapolation, residual variation and association versus causation."
  ],
  [
    "Correlation hypothesis test",
    "Sample r estimates population ρ. Two-sided H₀:ρ=0; H₁:ρ≠0. Under assumptions, t=r√[(n−2)/(1−r²)] with n−2 df. Compare |t| with positive critical t or p with α. Sample size affects significance; a strong r can be non-significant with small n.",
    "Guide example r=.9953687,n=8 gives t≈25.36, df=6, t*=2.447: reject. Small sample x=1..5,y=[2,4,5,4,5] gives r=.7746,R²=.60,t=2.121,df=3,t*=3.182: fail to reject.",
    "import numpy as np\nfrom scipy import stats\nx=np.array([1,2,3,4,5]); y=np.array([2,4,5,4,5]); n=len(x)\nr,p=stats.pearsonr(x,y); t=r*np.sqrt((n-2)/(1-r*r))\nprint(r,t,n-2,p) # .7746, 2.1213, 3, .1240",
    "Do not accept H₀ or claim causation. Need n>2 and nonconstant paired variables; |r|=1 makes the ordinary t formula singular. Report signed r and two-sided p.",
    "For n=10,r=−.65,t*=2.306, state hypotheses, calculate t, df and decision at 5%; conclude in context.",
    "Write a Pearson test for x=[1,2,3,4,5],y=[2,4,5,4,5]; print r,R²,t,df,p and decision.",
    "Explain why n matters, assumptions, and edge cases r=0, constant input and perfect correlation."
  ]
];
const pack = structuredClone(SDS600Pack);
pack.subject = "SDS600 · Exam revision v2";
pack.format = "Expanded tutor-created lessons aligned to guide pp. 2–14 and both practice papers. Original v1 room remains available. Written working and code require external marking; use method and follow-through marks.";
const q=(id,prompt,marks,type="theory")=>({id,prompt,marks,type});
const group=(id,prompt,parts)=>({id,prompt,parts:parts.map(([p,m,t],i)=>q("p"+(i+1),p,m,t||"calculation"))});
pack.lessons.forEach((l,i)=>{const [heading,explain,worked,code,trap,a,c,d]=rows[i]; l.id="v2-"+l.id; l.sections.push({title:"Understand: "+heading,text:explain},{title:"Worked example — follow the method",text:worked},{title:"Python and expected behaviour",text:i===0?"Use categories for labels and numerical arrays for measurements.": "Read each line; predict the result before comparing with the worked example.",...(i===0?{}:i===6?{}:{code})},{title:"Check yourself",text:trap},{title:"Revision checklist",text:"Explain the definition without notes; choose the correct formula and denominator; show intermediate working and units; interpret the answer in context; then attempt the assessment."}); if(i===0)l.sections[ l.sections.length-3 ].text=code; if(i===6)l.sections[l.sections.length-3].code=code; l.questions.push(q("v2-method",a,8,"calculation"),q("v2-code",c,6,i===0?"theory":"programming"),q("v2-explain",d,6));});
const section=(i,s)=>pack.lessons[i-1].sections.push(s);
section(3,{title:"Deviation table",text:"All deviations add to zero; squares sum to 88.",table:[["x","x−x̄","(x−x̄)²"],[6,-4,16],[8,-2,4],[8,-2,4],[10,0,0],[18,8,64],["Σ=50",0,88]],mathLayout:"sample-variance"});
section(6,{title:"Four disjoint regions",text:"All 200 customers are counted exactly once.",table:[["","B","Not B","Total"],["A",20,60,80],["Not A",40,80,120],["Total",60,140,200]]});
section(8,{title:"Translate wording to code",text:"Use the interval-specific λ.",table:[["Wording","Python"],["Exactly k","pmf(k,lam)"],["At most k","cdf(k,lam)"],["Fewer than k","cdf(k-1,lam)"],["More than k","sf(k,lam)"],["At least k","sf(k-1,lam)"]]});
section(10,{title:"Critical t values (two sided)",text:"Study guide p. 8.",table:[["df","90%","95%","99%"],[5,2.015,2.571,4.032],[9,1.833,2.262,3.250],[11,1.796,2.201,3.106],[15,1.753,2.131,2.947],[24,1.711,2.064,2.797],[49,1.677,2.010,2.680]]});
section(11,{title:"ANOVA table",text:"SS total = 20; total df = 8. IBM guide reports SSB 179728867, SSW 33233457003, MSB 89864434 and MSW 22652936.",table:[["Source","SS","df","MS","F"],["Between",14,2,7,7],["Within",6,6,1,"—"],["Total",20,8,"—","—"]],explorer:{title:"Build the ANOVA table",steps:[{label:"1 Group means",detail:"A=5, B=8, C=6; grand=57/9."},{label:"2 SSB",detail:"Weight each squared mean deviation by group size; SSB=14."},{label:"3 SSW",detail:"Sum squared deviations around own group mean; SSW=6."},{label:"4 Degrees of freedom",detail:"2 and 6; total 8."},{label:"5 F and decision",detail:"7/1=7; p≈.027; reject at 5%."}]}});
const x=[4,6,7,9,11,13,15,18],y=[52,58,63,71,75,83,86,96];section(12,{title:"Five-column Pearson calculation",text:"Use paired rows, then sum each column.",table:[["x","y","x²","y²","xy"],...x.map((v,i)=>[v,y[i],v*v,y[i]*y[i],v*y[i]]),[83,584,1021,44204,6558]]});
pack.mocks=[{id:"v2-maths",title:"Mock mathematics v2 · 100 marks · 2 hours",questions:[
group("a1","Section A · A delivery company records route code, service rating (1–5), parcel count, mass in kg and calendar year.",[["Classify type and scale for each (1 per correct pair).",5,"short"],["Explain why 30°C is not twice 15°C but 30 kg is twice 15 kg.",2,"theory"],["Choose centre for the service rating and justify.",3,"theory"]]),
group("a2","Sample delivery times in minutes: 9, 12, 10, 11, 12, 14, 16, 44. Show working.",[["Mean",2],["Sorted median",1],["Mode",1],["Sample variance with deviation table",3],["Sample SD",1],["CV (%)",1],["Best centre and reason including skew",2,"theory"],["Variance units",1,"short"]]),
group("b1","Section B · 400 accounts: 220 use app A, 140 use app B and 80 use both.",[["P(A)",1],["P(A∩B)",1],["P(A∪B), formula and substitution",3],["P(B|A)",2],["P(A|B)",2],["Test independence and conclude",3]]),
group("b2","One ticket from 50 tickets: 20 red, 15 blue, 15 yellow. Separately P(C)=.3, P(D)=.6, independent.",[["Explain exclusivity and find P(red or blue)",2],["Find intersection and union of C and D",3],["Can positive-probability disjoint events be independent? Explain.",1,"theory"]]),
group("b3","Calls average 4 per hour.",[["State model and two conditions",2,"theory"],["P(exactly 2 in one hour)",2],["λ and P(none in 15 minutes)",2],["P(at most 2 in one hour)",2],["P(at least 3 in one hour)",1],["λ and P(more than 5 in 2 hours)",3]]),
group("c1","Section C · Random sample of 16 orders, mean R3200, s=R400, σ unknown. Assume normal population. t* at df=15: 90% 1.753; 99% 2.947.",[["Why t?",1,"theory"],["df and 90% critical t",2],["SE",2],["90% margin of error",2],["90% interval",2],["Interpret in context",2,"theory"],["99% interval and compare width",3]]),
group("d1","Section D · Three independent groups: A=[10,12,14,16], B=[18,20,22,24], C=[12,14,16,18]. α=.05, F*(2,9)=4.26.",[["Hypotheses",2,"theory"],["Group means and grand mean",3],["SSB",3],["SSW",3],["Both df",2],["MSB and MSW",2],["F and ANOVA table",2],["Decision, contextual conclusion and limitation",2,"theory"],["Why not multiple t-tests?",1,"theory"]]),
group("e1","Section E · Weekly spend x=[1,2,3,4,5,6,7,8] (R1000), signups y=[12,15,13,19,21,20,25,28]. Two-tailed t*(6)=2.447.",[["Five-column table and totals",2],["Pearson r",3],["Direction and strength",1,"theory"],["R² and interpretation",2],["Hypotheses, df, t, decision and contextual conclusion",3],["Regression slope and intercept",2],["Predict at x=4.5 and interpret slope",1]])]},
{id:"v2-python",title:"Mock Python v2 · 100 marks · 2 hours",questions:[
group("a1","Section A — code completion. Assume import numpy as np, pandas as pd; x=np.array([10,12,12,14,17,20]). Fill blanks.",[["mean=np.mean(___)",2,"programming"],["median=np.___(x)",2,"programming"],["mode=pd.Series(x).___()[0]",2,"programming"],["var=np.var(x, ___)",2,"programming"],["cv=___ (percentage sample CV)",2,"programming"]]),
group("a2","X=np.array([[2,100,300],[3,200,400],[4,300,500]]); w=np.array([0,1,1]). Fill blanks.",[["X.mean(___) for column means",2,"programming"],["cost=___ using matrix-vector product",2,"programming"],["Y=X.___() before adding a fee",2,"programming"],["T=X.___ for transpose",2,"programming"],["parts=X[___,1] all rows",2,"programming"]]),
group("a3","from scipy import stats; lam=4; pa,pb,pab=.5,.4,.2. Fill blanks.",[["p0=stats.poisson.pmf(___)",2,"programming"],["p_le2=stats.poisson.___(2,lam)",2,"programming"],["p_ge3=___",2,"programming"],["lam15=___; p_none=stats.poisson.pmf(0,___)",2,"programming"],["union=___",2,"programming"]]),
group("a4","import numpy as np; from scipy import stats; x=np.array([10,12,14,16,18,20]); n=len(x); m=x.mean(). Fill blanks.",[["s=___ for sample SD",2,"programming"],["se=___",2,"programming"],["t=stats.t.ppf(___,df=___) for 95%",2,"programming"],["me=___; lo,hi=___,___",2,"programming"]]),
group("a5","from scipy import stats; a=[10,12,14]; b=[15,17,19]; c=[11,13,15]; k=3; N=9. Fill blanks.",[["F,p=___",2,"programming"],["dfb=___; dfw=___",2,"programming"],["if ___: print('Reject H0')",3,"programming"]]),
group("b1","Section B — Debugging. import numpy as np; x=np.array([4,5,7,8,20]); m=x.mean(); med=x.median(); v=np.var(x); s=np.sqrt(v); cv=m/s*100. Identify, explain, correct each.",[["Median error",3,"programming"],["Variance error and Bessel correction",4,"programming"],["CV error",3,"programming"]]),
group("b2","from scipy import stats; lam=4; p2=stats.poisson.pmf[2,lam]; lam2=lam*120; tail=stats.poisson.cdf(5,lam2). Intended: exactly 2 in hour, λ in two hours, more than 5 in two hours.",[["First error, reason, correction",3,"programming"],["Second error, reason, correction",3,"programming"],["Third error, reason, correction",3,"programming"],["Classify runtime versus silent errors",1,"short"]]),
group("b3","from scipy import stats; a=[1,2,3]; b=[4,5,6]; c=[2,3,4]; k=3; N=9; F,p=stats.f_oneway(a,b,c); dfw=N-1; if p>0.05: print('Reject H0'); r,_=stats.pearsonr([1,2,3,4],[2,4,3,7]); r2=r*2. Correct errors.",[["df error, reason, correction",3,"programming"],["decision error, reason, correction",3,"programming"],["R² error, reason, correction",3,"programming"],["Which output could be impossible and why?",1,"theory"]]),
group("c1","Section C — Write from scratch. data=[20,21,22,24,25,26,28,30]. Write ci_report(data,conf). Supply one coherent function or numbered code fragments with consistent variable names.",[["Convert array, n, mean, sample SD",3,"programming"],["SE",1,"programming"],["alpha and t critical with df",2,"programming"],["ME and bounds",2,"programming"],["Print all seven values and return tuple",2,"programming"],["Call at .95 and .99",2,"programming"]]),
group("c2","Write anova_corr(). Groups a=[10,12,14,16], b=[18,20,22,24], c=[12,14,16,18]; x=[1,2,3,4,5,6], y=[3,5,4,8,9,11]. Include imports; use coherent fragments.",[["Grand mean, SSB, SSW manually with NumPy",4,"programming"],["MSB, MSW, F",2,"programming"],["f_oneway check and decision",2,"programming"],["pearsonr and R²",2,"programming"],["t statistic and df",2,"programming"],["Slope, intercept and print results",1,"programming"]])]}];
return pack;
})();
