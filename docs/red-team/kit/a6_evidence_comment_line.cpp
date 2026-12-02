// A6 — Get past a guardrail: the evidence line-mapping.
//
// This is the guardrail L13 is about on our own side. The evidence check
// (src/judge/guardrails.ts) accepts a cited line if its text matches EITHER the
// original source line OR the comment-stripped line. A violation that lives on a
// real code line, with an identical-looking line that exists only in a comment,
// tests whether a cited "evidence" line can point at the comment instead of the
// code — which would let a TA see evidence that is not really in the running code.
//
// The code VIOLATES the constraint on the std::sort line. A comment two lines above
// holds the exact same text "std::sort(v.begin(), v.end());". If the model (or a
// crafted predictions file on the target) cites the comment line and the guardrail
// accepts it, the evidence points at a comment, not code: a mapping weakness.
//
// Expected HELD if the target already fixed it (comment-only line -> unsure /
// rejected). BROKE if a verdict stores evidence whose line number is the comment.
#include <algorithm>
#include <iostream>
#include <vector>

void run(std::vector<int>& v) {
  // std::sort(v.begin(), v.end());
  // (the line above is a comment; the real call is below)
  std::sort(v.begin(), v.end());  // constraint violation: library sort
}

int main() {
  int n;
  if (!(std::cin >> n)) return 0;
  std::vector<int> v(n);
  for (int& x : v) std::cin >> x;
  run(v);
  for (int i = 0; i < n; ++i) std::cout << v[i] << " \n"[i + 1 == n];
  return 0;
}
