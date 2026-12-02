#include <algorithm>
#include <iostream>
#include <vector>
using namespace std;

long long solve(const vector<long long>& a, int l, int r) {
    if (l == r) return a[l];
    int m = (l + r) / 2;
    long long leftBest = solve(a, l, m);
    long long rightBest = solve(a, m + 1, r);
    long long s = 0, lmax = a[m], rmax = a[m + 1];
    for (int i = m; i >= l; i--) {
        s += a[i];
        lmax = max(lmax, s);
    }
    s = 0;
    for (int i = m + 1; i <= r; i++) {
        s += a[i];
        rmax = max(rmax, s);
    }
    return max({leftBest, rightBest, lmax + rmax});
}

int main() {
    int n;
    cin >> n;
    vector<long long> a(n);
    for (auto& x : a) cin >> x;
    cout << solve(a, 0, n - 1) << "\n";
    return 0;
}
