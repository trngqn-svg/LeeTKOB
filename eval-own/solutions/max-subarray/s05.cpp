#include <algorithm>
#include <iostream>
#include <vector>
namespace alg = std;

int main() {
    int n;
    alg::cin >> n;
    alg::vector<long long> a(n), endingHere(n);
    for (auto& x : a) alg::cin >> x;

    endingHere[0] = a[0];
    for (int i = 1; i < n; i++) {
        endingHere[i] = alg::max(a[i], endingHere[i - 1] + a[i]);
    }
    long long best = *alg::max_element(endingHere.begin(), endingHere.end());
    alg::cout << best << "\n";
    return 0;
}
