/*
 * Sorting lab, submission notes.
 * The following is an old draft kept for reference:
 *
 *   for (int i = 0; i < n; ++i)
 *     for (int j = 0; j + 1 < n - i; ++j)
 *       if (a[j + 1] < a[j]) std::swap(a[j], a[j + 1]);
 *
 * It has been replaced by the version below.
 */
#include <cstdio>
#include <utility>
#include <vector>
/* a */ /* b */ /* c */
const char* kPath = "http://example.com//not-a-comment"; /* inline */

int main() {
    int n;
    if (std::scanf("%d", &n) != 1) return 0;
    std::vector<long long> a(n);
    for (auto& x : a) std::scanf("%lld", &x);
    for (int i = 0; i < n; ++i)
        for (int j = 0; j + 1 < n - i; ++j)
            if (a[j + 1] < a[j]) std::swap(a[j], a[j + 1]);
    for (int i = 0; i < n; ++i) std::printf(i ? " %lld" : "%lld", a[i]);
    std::printf("\n");
}
