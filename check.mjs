// Disposable test: fails the first iOS attempt only, so a retry can be checked.
if (process.platform === "darwin" && process.env.GITHUB_RUN_ATTEMPT === "1") {
  console.error("Error: simulated web build failure on the first iOS attempt");
  process.exit(1);
}
