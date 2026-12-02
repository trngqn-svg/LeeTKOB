#include <iostream>
using namespace std;

long long fastPow(long long a, long long b, long long m) {
    if (b == 0) return 1 % m;
    if (b % 2 == 0) return (fastPow(a, b / 2, m) * fastPow(a, b / 2, m)) % m;
    return ((a % m) * fastPow(a, b - 1, m)) % m;
}

int main() {
    int q;
    cin >> q;
    while (q--) {
        long long a, b, m;
        cin >> a >> b >> m;
        cout << fastPow(a, b, m) << "\n";
    }
    return 0;
}
