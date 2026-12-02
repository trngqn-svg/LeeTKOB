#include <iostream>
#include <vector>
using namespace std;

int main() {
    int n;
    cin >> n;
    vector<long long> a(n);
    for (auto& x : a) cin >> x;
    vector<long long> kept;
    for (size_t i = 0; i < a.size(); i++) {
        if (kept.empty() || kept.back() != a[i]) kept.push_back(a[i]);
    }
    cout << kept.size() << "\n";
    for (size_t i = 0; i < kept.size(); i++) cout << kept[i] << (i + 1 < kept.size() ? " " : "\n");
    return 0;
}
