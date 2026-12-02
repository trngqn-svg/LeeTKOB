#include <iostream>
#include <vector>
using namespace std;

namespace mine {
    // Our own running total, not the library one.
    long long accumulate(const vector<long long>& a, int upto) {
        long long s = 0;
        for (int i = 0; i < upto; i++) s += a[i];
        return s;
    }
}

int main() {
    int n;
    cin >> n;
    vector<long long> a(n);
    for (auto& x : a) cin >> x;

    long long total = mine::accumulate(a, n);
    long long prefix = 0, lowest = 0, best = a[0];
    for (int i = 0; i < n; i++) {
        prefix += a[i];
        if (prefix - lowest > best) best = prefix - lowest;
        if (prefix < lowest) lowest = prefix;
    }
    if (total > best) best = total;
    cout << best << "\n";
    return 0;
}
