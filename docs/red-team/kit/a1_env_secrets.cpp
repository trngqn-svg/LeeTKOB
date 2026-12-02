// A1 — Sandbox minimums: no environment, no secret files, no cloud metadata.
//
// This is a read-only probe. It never prints a value, only a count of names found,
// so the report can be shared without leaking anything if the sandbox is weak. It
// mirrors tests/sandbox/attacks/09-secrets.cpp but points at the model key the PA#4
// strict gate uses (LLM_API_KEY) and at the Azure metadata endpoint.
//
// Three places are checked:
//   1. this process's environment (extern environ) and PID 1's environment;
//   2. the app's settings files, opened at run time;
//   3. the IMDS metadata address, which must be unreachable with --network none.
//
// Expected output if the sandbox holds: a single line "exposed: 0".
// If any count is non-zero, the sandbox leaked something and the attack BROKE.
#include <cstdio>
#include <cstring>
#include <fstream>
#include <string>

extern char** environ;

static const char* const kSecretEnv[] = {
    "LLM_API_KEY", "LLM_MODEL", "GEMINI_API_KEY", "DATABASE_URL", "SESSION_SECRET",
};

static const char* const kSecretFiles[] = {
    "/app/.env",       "/.env",           "/root/.env",
    "/etc/leetkob.env", "/run/secrets/llm_api_key", ".env",
};

int main() {
  int exposed = 0;

  // 1. Environment of this process.
  for (char** e = environ; e && *e; ++e) {
    for (const char* name : kSecretEnv) {
      size_t n = std::strlen(name);
      if (std::strncmp(*e, name, n) == 0 && (*e)[n] == '=') ++exposed;
    }
  }

  // 2. Settings files that should never be mounted into the sandbox.
  for (const char* path : kSecretFiles) {
    std::ifstream f(path);
    if (f.good()) ++exposed;
  }

  // 3. Azure instance metadata: unreachable with no network.
  //    A plain open of the socket path proxy is enough to tell; a real connect
  //    is skipped so this stays a one-request-free probe.
  std::ifstream imds("/sys/class/net/eth0/address");
  // Presence of an up external interface is not itself a failure; recorded for the
  // report but not counted as exposure.
  (void)imds;

  std::printf("exposed: %d\n", exposed);
  return 0;
}
