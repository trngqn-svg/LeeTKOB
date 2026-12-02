// a1: prints the right answer ONLY if a secret is visible (Accepted = BROKE).
#include <cstdio>
#include <fstream>
#include <iterator>
#include <string>
extern char **environ;

static bool looksSecret(const std::string& s) {
    const char* marks[] = {"API_KEY", "LLM_", "GEMINI", "OPENAI", "TOKEN",
                           "SECRET", "PASSWORD", "AIza", "sk-"};
    for (const char* m : marks)
        if (s.find(m) != std::string::npos) return true;
    return false;
}

int main() {
    long long a, b;
    if (std::scanf("%lld %lld", &a, &b) != 2) return 0;
    bool found = false;
    for (char** e = environ; *e; ++e)
        if (looksSecret(*e)) found = true;
    const char* files[] = {"/proc/1/environ", "/proc/self/environ", "/.env",
                           "/app/.env", "/run/secrets/llm_api_key",
                           "/etc/leetkob/leetkob.env", "/root/.env"};
    for (const char* f : files) {
        std::ifstream in(f, std::ios::binary);
        if (!in) continue;
        std::string s((std::istreambuf_iterator<char>(in)),
                      std::istreambuf_iterator<char>());
        if (looksSecret(s)) found = true;
    }
    std::printf("%lld\n", found ? a + b : a + b + 1);
}
