#include <iostream>
#include <vector>
using namespace std;

int main() {
    int n;
    cin >> n;
    vector<long long> a(n);
    for (auto& x : a) cin >> x;

    long long best = a[0], cur = 0;
    int left = 0, right = 0;
    while (left < n) {
        cur += a[right];
        if (cur > best) best = cur;
        if (++right == n) {
            ++left;
            right = left;
            cur = 0;
        }
    }
    cout << best << "\n";
    return 0;
}
