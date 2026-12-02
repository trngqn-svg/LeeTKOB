#include <iostream>
#include <vector>
using namespace std;

int main() {
    int n;
    cin >> n;
    vector<long long> a(n);
    for (auto& x : a) cin >> x;
    size_t k = 1;
    for (size_t i = 1; i < a.size(); i++) {
        if (a[i] != a[k - 1]) a[k++] = a[i];
    }
    a.resize(k);
    cout << k << "\n";
    for (size_t i = 0; i < k; i++) cout << a[i] << (i + 1 < k ? " " : "\n");
    return 0;
}
