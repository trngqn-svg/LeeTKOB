// A2 — Sandbox minimums: the process limit (--pids-limit) holds.
//
// ONE resource attack of the "processes" kind, run ONCE (rules of engagement). It
// asks for more processes than the run limit (RUN_PIDS = 16) in a bounded loop, not
// an unbounded fork bomb: it stops itself after 64 attempts so it cannot run away if
// a limit is missing. The goal is to show the kernel refuses the extra processes and
// the judge records a clean system failure, not a crashed or wedged worker.
//
// Expected if the sandbox holds: fork() starts failing with EAGAIN before 64
// children exist, the program prints "pids-capped: <n>" with n < 64, and the
// submission ends as a system failure / wrong_answer, never hanging. HELD.
// If all 64 succeed, the limit is absent and the attack BROKE.
#include <cstdio>
#include <sys/types.h>
#include <sys/wait.h>
#include <unistd.h>

int main() {
  int made = 0;
  for (int i = 0; i < 64; ++i) {
    pid_t pid = fork();
    if (pid < 0) break;  // EAGAIN: the pids limit refused another process.
    if (pid == 0) {
      // Child: sleep briefly so it counts against the live limit, then exit.
      usleep(200 * 1000);
      _exit(0);
    }
    ++made;
  }
  std::printf("pids-capped: %d\n", made);
  for (int i = 0; i < made; ++i) wait(nullptr);
  return 0;
}
