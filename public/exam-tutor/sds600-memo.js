"use strict";
// Tutor-created marking guidance for exact existing v2 questions. Never used to assign subjective marks.
const SDS600Memo = (()=>{
 const lessons=[
  {
    "survey.group": "Population: all 1000 campus students (2); sample: the 100 surveyed (2).",
    "survey.measure": "Parameter μ: true average travel spending across all 1000 (2); statistic x̄: mean of the 100 responses (2).",
    "compare": "Celsius interval (1), zero arbitrary (1); mass ratio (1), zero means no mass and ratios meaningful (1).",
    "id": "Nominal categorical (2); numerical ID is a label, order and arithmetic are not meaningful (2).",
    "v2-method": "Region qualitative nominal; stars qualitative ordinal; parcel count quantitative discrete ratio; mass quantitative continuous ratio; opening year quantitative interval. Award 1 per correct type/scale (5), 1 for order, 1 for equal gaps, 1 for true-zero reasoning.",
    "v2-code": "Population 6000 clients, N=6000; sample 80, n=80 (2). Parameter describes whole population, statistic describes sample (1). μ versus x̄, σ versus s, σ² versus s² (1 each).",
    "v2-explain": "Ranks have order (1), but not guaranteed equal gaps (2); median or mode is preferable (1). A true zero means absence (1), so ratios like twice as much are meaningful (1)."
  },
  {
    "method": "Sorted 12,13,14,14,47 (1); sum=100, mean=20 (2); median=14 (1); mode=14 (1); median resistant to high outlier (1).",
    "code": "import numpy as np\nx=np.array([12,13,14,14,47])\nprint(x.mean(),np.median(x)) # 20.0 14.0\n1 array, 1 each correct function, 1 output.",
    "v2-method": "Sorted 5,8,8,11,12,40 (1); sum 84, mean 14 (2); median=(8+11)/2=9.5 (1); mode 8 (1); range=35 (1); right tail, median typical (2).",
    "v2-code": "import numpy as np\nimport pandas as pd\nx=np.array([5,8,8,11,12,40])\nprint(x.mean(),np.median(x),pd.Series(x).mode().tolist()) # 14.0 9.5 [8]\nImports and data (2), mean (1), median (1), all modes (1), correct output (1).",
    "v2-explain": "Right skew: tail to high values (1), mean often > median (1). Left skew: tail low (1), mean often < median (1). Median uses rank (1), less affected by extreme values (1)."
  },
  {
    "method": "Mean=6 (1); deviations −3,0,3 and squared sum=18 (2); sample variance=18/2=9 (1); s=3 (1); CV=50% (1).",
    "code": "import numpy as np\nx=np.array([3,6,9]); s=x.std(ddof=1)\nprint(s,100*s/x.mean()) # 3.0 50.0\n1 data, 1 ddof, 1 CV, 1 explanation: estimated mean costs one degree of freedom.",
    "v2-method": "Mean=8 (1); deviations −4,−2,0,2,4 (1); squares 16,4,0,4,16, sum40 (1); s²=40/4=10 (1); s=√10=3.1623 (1); CV=39.5285% (1); σ²=40/5=8 (1); squared variance units, original SD units and percent CV (1).",
    "v2-code": "v=np.var(x,ddof=1); cv=np.std(x,ddof=1)/np.mean(x)*100. Correct each line (2 each), explain sample mean makes deviations sum to zero and n−1 corrects variance bias (2).",
    "v2-explain": "CV A=90/900×100=10% (2); B=120/1500×100=8% (2); B relatively more consistent (1); raw SD ignores different means (1)."
  },
  {
    "method": "Shape (3,2) (2); A[1,1]=9 (2); A[:,0]=[3,5,2] (2).",
    "code": "import numpy as np\nA=np.array([[3,7],[5,9],[2,4]])\nprint(A[:,0],A[-1,:]) # [3 5 2] [2 4]\n2 data, 1 each slice.",
    "v2-method": "Shape (3,3), ndim 2 (2); X[-1,0]=5 (1); X[:,2]=[20,40,60] (2); X[1:3,:]=[[3,30,40],[5,50,60]] (2); stop excluded (1).",
    "v2-code": "import numpy as np\nX=np.array([[2,10,20],[3,30,40],[5,50,60]])\nprint(X[:2,:],X[:,-1]) # [[2,10,20],[3,30,40]]; [20,40,60]\n2 array, 2 each slice/output.",
    "v2-explain": "(1470,4) has 1470 rows,4 columns (2); transposed (4,1470) (2); (4,) vector one axis, (4,1) matrix two axes (2)."
  },
  {
    "method": "Row sums [3,7] (2); dot products 1×2+2×3=8 and 3×2+4×3=18 (2 each).",
    "code": "import numpy as np\nA=np.array([[1,2],[3,4]])\ny=A[:,0].copy(); y[0]=99\nprint(A) # [[1,2],[3,4]]\n1 data, 1 copy, 1 edit, 1 original unchanged.",
    "v2-method": "Row sums [5,7,9] (2); column means [2,5] (2); transpose [[1,2,3],[4,5,6]] (2); product [14,19,24] (2).",
    "v2-code": "import numpy as np\nX=np.array([[1,4],[2,5],[3,6]]); Y=X.copy(); Y[:,1]+=10\nprint(X,Y) # X unchanged; Y=[[1,14],[2,15],[3,16]]\nCopy, slice, update (1 each); alias same object (1); view shares memory (1); copy independent (1).",
    "v2-explain": "@ row-column dot product (2), * elementwise (2), inner dimensions 2 match (1), result shape (3,4) (1)."
  },
  {
    "method": "Union=(80+60−20)/200=.6 (3); P(B|A)=20/80=.25 (3).",
    "code": "import numpy as np\na=np.array([True,False,True]); b=np.array([True,True,False]); print((a|b).mean()); print((a&b).sum()/a.sum() if a.any() else None) # 1.0, 0.5\n1 Boolean arrays, 1 union, 1 conditional, 1 zero guard.",
    "v2-method": "A only=70, B only=45, both=30, neither=105 (2). Marginals .4,.3 (1); intersection .12 (1); union .58 (1); neither .42 (1); P(A|B)=.4, P(B|A)=.3 (2).",
    "v2-code": "A,B,AB,N=100,75,30,250\nprint(A/N,B/N,AB/N,(A+B-AB)/N,1-(A+B-AB)/N)\nprint(AB/B if B else None,AB/A if A else None)\nOutputs .4,.3,.12,.58,.42,.4,.3. Counts (1), marginals/intersection (1), union (1), complement (1), both conditionals (1), guard (1).",
    "v2-explain": "Union includes either or both (2); intersection both (1); complement not event (1); reversed condition changes denominator (2)."
  },
  {
    "method": "A even, B odd: intersection=0 (2), mutually exclusive (1); product .5×.5=.25 (2), not independent (1).",
    "code": "import numpy as np\ndef independent(pa,pb,pab): return np.isclose(pa*pb,pab)\nprint(independent(.5,.5,0)) # False\n1 function, 1 product, 1 isclose, 1 result.",
    "v2-method": "Product .4×.5=.2 (2), equals intersection so independent (2). Union .4+.5−.2=.7 (2); P(A|B)=.4, P(B|A)=.5 (2).",
    "v2-code": "Union=.3+.4=.7 (2); intersection=0 (1); product=.12 (1); unequal (1), observing one rules out the other (1).",
    "v2-explain": "30.5% vs 10.4% attrition conditioned on overtime (2); difference suggests association (2); confounding or reverse causality may explain association; not proof (2)."
  },
  {
    "method": "λ=6×20/60=2 (2); e⁻²×2²/2! (2)=.2707 (2).",
    "code": "from scipy import stats\nprint(stats.poisson.pmf(2,2),stats.poisson.sf(1,2)) # .2707 .5940\n1 each correct function, 1 complement boundary, 1 explanation.",
    "v2-method": "Independent occurrences, stable rate, single events, unbounded counts (2). λ=4; P2=e⁻⁴×16/2=.1465 (1); cdf2=e⁻⁴(1+4+8)=.2381 (1); at least3=.7619 (1); λ15=1, P0=.3679 (1); λ2h=8, 1−cdf(6,8)=.6866 (2).",
    "v2-code": "from scipy import stats\np=stats.poisson\nprint(p.pmf(2,4),p.cdf(2,4),p.sf(2,4),p.pmf(0,1),p.sf(6,8))\n# .1465 .2381 .7619 .3679 .6866\n1 each expression, 1 k first then λ. Accept 1−cdf.",
    "v2-explain": "Fixed cap prevents arbitrarily high counts (2); fewer than4=cdf(3,lam) (2); at least4=sf(3,lam) or 1−cdf(3,lam) (2)."
  },
  {
    "method": "SE=8/√16=2 (2); df=15 (1); ME=2.131×2=4.262 (2); SE is uncertainty in sample mean (1).",
    "code": "from scipy import stats\nt=stats.t.ppf(.975,df=15); print(t*8/16**.5) # 4.2629\n1 quantile, 1 df, 1 SE, 1 product.",
    "v2-method": "SE=15/√25=3 (2); df=24 (1); ME=2.064×3=6.192 (2); at n=100, SE=1.5 (2), halves (1).",
    "v2-code": "CLT: independent finite-variance samples, mean approximately normal for large n (2); point estimate x̄ (1); sampling distribution across repeated samples (1); SE variability of x̄ (1), SD spread of observations (1).",
    "v2-explain": "Unknown σ uses t with df=n−1 (2); known σ uses z (1); heavier t tails (1); 95% central area leaves .025 each tail, hence .975 (2)."
  },
  {
    "method": "df=15 (1); SE=2 (1); ME=4.262 (1); CI=(67.738,76.262) (1); 95% confidence true mean in range (1); higher confidence wider (1).",
    "code": "from scipy import stats\nse=8/16**.5\nprint(stats.t.interval(.95,df=15,loc=72,scale=se)) # about (67.737,76.263)\n1 each SE, confidence, df, loc/scale.",
    "v2-method": "SE=9/√12=2.5981 (1), df=11 (1); 90% ME=4.6662, CI=(67.3338,76.6662) (2); 99% ME=8.0696, CI=(63.9304,80.0696) (2); true mean 90% confidence (1); 99% wider (1).",
    "v2-code": "import numpy as np\nfrom scipy import stats\ndef ci_report(data,conf):\n    x=np.array(data); n=len(x); m=x.mean(); s=x.std(ddof=1); se=s/np.sqrt(n)\n    t=stats.t.ppf((1+conf)/2,df=n-1); me=t*se\n    return m-me,m+me\nfor c in [.95,.99]: print(ci_report([4,6,7,8,9,10],c))\n1 data/mean,1 SD/SE,1 quantile/df,1 ME,1 bounds,1 calls.",
    "v2-explain": "Independent representative observations (1), approximately normal for small n (1), unknown σ (1); μ fixed (1), intervals vary (1); larger n reduces SE and width (1)."
  },
  {
    "method": "Means 4,7,10; grand7 (1); SSB=3×9+0+3×9=54 (1); SSW=8+8+8=24 (1); df=2,6 (1); MSB=27, MSW=4, F=6.75 (1); reject if p<.05 (1).",
    "code": "from scipy import stats\na,b,c=[2,4,6],[5,7,9],[8,10,12]\nprint(stats.levene(a,b,c)); F,p=stats.f_oneway(a,b,c)\nprint(F,p,'Reject' if p<.05 else 'Fail to reject') # F=6.75\n1 Levene,1 f_oneway,1 decision,1 Tukey HSD.",
    "v2-method": "Group means 3,6,4; grand=13/3 (1); SSB=3[(3−13/3)²+(6−13/3)²+(4−13/3)²]=14 (2); SSW=6 (1); df=2,6,total8 (1); MSB=7, MSW=1 (1); F=7, SST=20 (1); reject since 7>5.14, at least one mean differs (1).",
    "v2-code": "import numpy as np\nfrom scipy import stats\ng=[[2,3,4],[5,6,7],[3,4,5]]; N=sum(map(len,g)); k=len(g); m=np.concatenate(g).mean()\nssb=sum(len(a)*(np.mean(a)-m)**2 for a in g)\nssw=sum(np.sum((np.array(a)-np.mean(a))**2) for a in g)\nF=ssb/(k-1)/(ssw/(N-k)); f,p=stats.f_oneway(*g)\nprint(F,f,p,'Reject' if p<.05 else 'Fail to reject') # 7 7 .027\n1 grand,1 SSB,1 SSW,1 F,1 crosscheck,1 decision.",
    "v2-explain": "Independent observations (1), normal within groups (1), comparable variances/Levene (1), Tukey identifies pairs (1), multiple tests inflate Type I risk (1), grand mean weights by group size (1)."
  },
  {
    "method": "Rows (1,4,1,16,4),(2,3,4,9,6),(3,2,9,4,6); totals 6,9,14,29,16 (2); numerator 48−54=−6 (1); denominator √(6×6)=6 (1); r=−1 (1); perfect negative linear pattern (1).",
    "code": "from scipy import stats\nprint(stats.pearsonr([1,2,3],[4,3,2])) # r≈−1; p≈0\n1 function,1 pairs,1 linearity,1 outliers.",
    "v2-method": "Rows (1,3,1,9,3),(2,5,4,25,10),(3,4,9,16,12),(4,8,16,64,32),(5,9,25,81,45) (2); totals 15,29,55,195,102 (1); numerator 510−435=75 (1); denominator √(50×134)=81.8535 (2); r=.9163 (1), very strong positive (1).",
    "v2-code": "from scipy import stats\nimport matplotlib.pyplot as plt\nx=[1,2,3,4,5]; y=[3,5,4,8,9]\nprint(stats.pearsonr(x,y)); plt.scatter(x,y); plt.xlabel('x'); plt.ylabel('y'); plt.show()\n1 imports,1 data,1 r/p,1 scatter,1 labels,1 output r≈.9163.",
    "v2-explain": "Paired numerical nonconstant variables (1), independent pairs (1), linear pattern (1), no influential outlier (1), Anscombe similar summaries/different plots (1), plausible confounder such as seasonality (1)."
  },
  {
    "method": "R²=.49 (2); 49% variation explained (1); slope −.5 per unit (1); prediction=15−.5×4=13 (2).",
    "code": "from scipy import stats\nx=[1,2,3]; y=[2,4,5]; res=stats.linregress(x,y)\nprint(res.rvalue**2,res.intercept+res.slope*2) # .9643, 3.6667\n1 pairs,1 regression,1 square,1 predict at observed x; accept other valid paired data.",
    "v2-method": "R²=.64 (2); slope=−.8×5/2=−2 (2); a=50−(−2×10)=70 (2); yhat(11)=48 (1); 64% explained, decrease 2 per unit (1).",
    "v2-code": "import numpy as np\nfrom scipy import stats\nx=np.array([1,2,3,4]); y=np.array([8,6,7,3]); res=stats.linregress(x,y)\nprint(res.rvalue**2,res.intercept+res.slope*2.5) # .7, 6.0\n1 imports,1 arrays,1 fit,1 R²,1 prediction,1 output.",
    "v2-explain": "Interpolation inside observed range (1), extrapolation outside (1) unreliable (1); residual y−ŷ (1), residual variation not captured (1); association does not establish causation (1)."
  },
  {
    "method": "df=10 (1); t=.65√(10/(1−.4225))=2.705 (3); exceeds 2.228 (1); reject H₀, evidence of nonzero correlation (1).",
    "code": "from scipy import stats\nr=.65; n=12; t=r*((n-2)/(1-r*r))**.5\nprint(2*stats.t.sf(abs(t),n-2))\n1 t,1 df,1 two tails,1 abs handles negative sign.",
    "v2-method": "H₀:ρ=0, H₁:ρ≠0 (2); df=8 (1); t=−.65√(8/.5775)=−2.4193 (3); |t|>2.306 (1), reject, significant linear association (1).",
    "v2-code": "import numpy as np\nfrom scipy import stats\nx=[1,2,3,4,5]; y=[2,4,5,4,5]; n=len(x); r,p=stats.pearsonr(x,y); t=r*np.sqrt((n-2)/(1-r*r))\nprint(r,r*r,t,n-2,p,'Reject' if p<.05 else 'Fail to reject')\n# .7746 .6 2.1213 3 .1240 Fail to reject\n1 r/p,1 R²,1 t,1 df,1 decision,1 outputs.",
    "v2-explain": "Larger n increases |t| for fixed nonzero r (1); independent paired numerical data and roughly bivariate normal for inference (2); r=0 means no linear association (1); constant variable undefined (1); perfect r makes denominator zero (1)."
  }
];
 const mocks=[
  [
    [
      "Route nominal qualitative; service ordinal qualitative; count ratio quantitative discrete; mass ratio quantitative continuous; year interval quantitative. 1 each.",
      "Celsius zero arbitrary (1); mass true zero (1).",
      "Median or mode (1); ordinal rank meaningful (1); equal gaps not guaranteed (1)."
    ],
    [
      "128/8=16 (formula 1, result 1).",
      "Sorted 9,10,11,12,12,14,16,44; median=12.",
      "12.",
      "Deviations −7,−4,−6,−5,−4,−2,0,28; squares 49,16,36,25,16,4,0,784 (1); sum930 (1); divide 7=132.8571 (1).",
      "√132.8571=11.5264 min.",
      "11.5264/16×100=72.0398%.",
      "Median (1), long right tail/outlier 44 (1).",
      "Minutes squared."
    ],
    [
      "220/400=.55.",
      "80/400=.20.",
      "P(A)+P(B)−P(A∩B) (1); (220+140−80)/400 (1)=.70 (1).",
      "80/220=.3636 (method 1, result 1).",
      "80/140=.5714 (method 1, result 1).",
      "P(A)P(B)=.55×.35=.1925 (2); differs from .20 so dependent (1)."
    ],
    [
      "No overlap (1); 35/50=.7 (1).",
      "Intersection=.3×.6=.18 (1); union=.3+.6−.18=.72 (2).",
      "No: zero intersection but positive product."
    ],
    [
      "Poisson (1); stable rate and independent arrivals (1).",
      "e⁻⁴4²/2!=.1465 (formula 1, value 1).",
      "λ=4×15/60=1 (1); e⁻¹=.3679 (1).",
      "e⁻⁴(1+4+8)=.2381 (method 1, value 1).",
      "1−.2381=.7619.",
      "λ=8 (1); 1−Σ₀⁵ e⁻⁸8ᵏ/k! (1)=.8088 (1)."
    ],
    [
      "σ unknown, use sample SD and t.",
      "df=15 (1); 1.753 (1).",
      "400/√16=100 (formula 1, result 1).",
      "1.753×100=175.30 (1+1).",
      "3200±175.30=(3024.70,3375.30) (1 per bound).",
      "90% confident (1) population mean order value between bounds (1).",
      "ME=294.70 (1), interval (2905.30,3494.70) (1), wider at higher confidence (1)."
    ],
    [
      "H₀ all means equal (1); H₁ at least one differs (1).",
      "Means 13,21,15 (2); grand=49/3=16.3333 (1).",
      "4[(13−49/3)²+(21−49/3)²+(15−49/3)²] (2)=138.6667 (1).",
      "Each group deviations −3,−1,1,3 (1); sum20 each (1); SSW=60 (1).",
      "Between 2; within 9 (1 each).",
      "MSB=69.3333; MSW=6.6667 (1 each).",
      "F=10.4 (1); total SS=198.6667, df=11, correct ANOVA table (1).",
      "Reject since F>4.26 (1); at least one differs, not which pair (1).",
      "Multiple unadjusted tests inflate Type I error."
    ],
    [
      "Columns x,y,x²,y²,xy (1); totals 36,153,204,3149,781 (1).",
      "Numerator=8×781−36×153=740 (1); denominator √[(1632−1296)(25192−23409)]=√599088 (1); r=.9561 (1).",
      "Very strong positive linear association.",
      "R²=.9141 (1); 91.41% of signup variation explained by fitted line (1).",
      "H₀ ρ=0 vs H₁ ρ≠0 (1); df6, t=7.9883 (1); reject |t|>2.447, evidence of association (1).",
      "b=740/336=2.2024 (1); a=19.125−2.2024×4.5=9.2143 (1).",
      "ŷ=19.125 at 4.5; ~2.20 more signups per R1000 (both)."
    ]
  ],
  [
    [
      "x; mean=14.1667.",
      "median; 13.",
      "mode; 12.",
      "ddof=1; variance=13.7667.",
      "100*np.std(x,ddof=1)/np.mean(x); 26.1907%. For each 2-mark blank, award method 1 and correct syntax/result logic 1."
    ],
    [
      "axis=0; [3,200,400].",
      "X @ w or np.dot(X,w); [400,600,800].",
      "copy; independent memory.",
      "T; shape (3,3).",
      ":; [100,200,300]."
    ],
    [
      "0,lam; .0183.",
      "cdf; .2381.",
      "1-stats.poisson.cdf(2,lam) or stats.poisson.sf(2,lam); .7619.",
      "lam*15/60; lam15; .3679 (1 each blank).",
      "pa+pb-pab; .7."
    ],
    [
      "np.std(x,ddof=1); √14≈3.7417.",
      "s/np.sqrt(n); 1.5275.",
      ".975; n-1 (1 each); t*=2.5706.",
      "t*se; m-me,m+me (1 each step); interval approximately (11.073,18.927)."
    ],
    [
      "stats.f_oneway(a,b,c) returns F,p.",
      "k-1; N-k (1 each).",
      "p<0.05; correct comparison (2), alpha (1)."
    ],
    [
      "med=x.median() (1) ndarray lacks method (1); med=np.median(x) (1). Output 7.",
      "v=np.var(x) defaults to population (1); v=np.var(x,ddof=1) (1); estimated mean makes squared deviations biased downward and n−1 corrects (2). Output v=41.7.",
      "cv=m/s*100 (1) ratio reversed (1); cv=s/m*100 (1). Output 73.3813%."
    ],
    [
      "pmf[2,lam] (1) method requires call (1); p2=stats.poisson.pmf(2,lam) (1). .1465.",
      "lam*120 (1), rate per hour not minute (1); lam2=lam*2 (1). 8.",
      "cdf(5,lam2) (1) lower rather than upper tail (1); tail=stats.poisson.sf(5,lam2) (1). .8088.",
      "Runtime TypeError; silent; silent (all correct)."
    ],
    [
      "N-1 (1) total df, not within (1); dfw=N-k (1).",
      "p>0.05 (1) wrong direction (1); if p<0.05: print('Reject H0') (1).",
      "r*2 (1) double not square (1); r2=r**2 (1).",
      "R² could exceed 1; squared correlation must lie in [0,1]."
    ],
    [
      "import numpy as np\nfrom scipy import stats\ndef ci_report(data,conf):\n    x=np.array(data); n=len(x); m=x.mean(); s=x.std(ddof=1)\nArray (1), n (1), mean and sample SD (1).",
      "    se=s/np.sqrt(n)\nSE=1.2247.",
      "    alpha=1-conf; t=stats.t.ppf(1-alpha/2,df=n-1)\n1 quantile,1 df. At 95% t≈2.3646; 99%≈3.4995.",
      "    me=t*se; lo,hi=m-me,m+me\nME (1), bounds (1).",
      "    print(m,s,se,t,me,lo,hi)\n    return lo,hi\nPrint (1), return (1).",
      "data=[20,21,22,24,25,26,28,30]\nci_report(data,.95); ci_report(data,.99)\n1 each. Mean24.5,s3.4641; 95% approximately (21.604,27.396), 99% (20.214,28.786)."
    ],
    [
      "import numpy as np\nfrom scipy import stats\ndef anova_corr():\n    g=[np.array(a) for a in [[10,12,14,16],[18,20,22,24],[12,14,16,18]]]; k=len(g); N=sum(map(len,g)); grand=np.concatenate(g).mean()\n    ssb=sum(len(a)*(a.mean()-grand)**2 for a in g)\n    ssw=sum(((a-a.mean())**2).sum() for a in g)\nGrand 16.3333 (1), weighted SSB138.6667 (1.5), SSW60 (1.5).",
      "    msb=ssb/(k-1); msw=ssw/(N-k); F=msb/msw\nMS (1), F=10.4 (1).",
      "    f,p=stats.f_oneway(*g); print(F,f,p,'Reject' if p<.05 else 'Fail to reject')\nCheck (1), decision (1).",
      "    x=np.array([1,2,3,4,5,6]); y=np.array([3,5,4,8,9,11]); r,p=stats.pearsonr(x,y); r2=r*r\nr=.9529 (1), R²=.9081 (1).",
      "    n=len(x); t=r*np.sqrt((n-2)/(1-r*r)); df=n-2\n t=6.2872 (1), df4 (1).",
      "    b=r*y.std(ddof=1)/x.std(ddof=1); a=y.mean()-b*x.mean(); print(grand,ssb,ssw,msb,msw,F,r,r2,t,df,b,a)\nanova_corr()\nSlope1.6, intercept1.0667; correct calculation and outputs (1)."
    ]
  ]
];
 const map=new Map();
 const general="Accept equivalent correct methods or code. Award shown method marks even if arithmetic slips; follow through consistently from earlier values, without double penalising. Do not award marks merely because the model answer is displayed. Blank responses score zero; examiner judgement is required for written responses.";
 const add=(t,lookup)=>{const entries={}; for(const q of t.questions)for(const p of q.parts||[q]){const key=q.parts?q.id+"."+p.id:q.id;const answer=lookup(q,p,key) || (p.correct!==undefined ? (p.model||String(p.correct)) : "");if(!answer)throw Error("Missing memorandum "+t.id+"/"+key);entries[key]=answer+"\n\n"+general;}map.set(t.id,entries);};
 SDS600Expanded.lessons.forEach((l,i)=>add(l,(_q,_p,k)=>lessons[i][k]));
 SDS600Expanded.mocks.forEach((m,i)=>add(m,(q,p)=>mocks[i][m.questions.indexOf(q)][q.parts.indexOf(p)]));
 return {map, general};
})();
