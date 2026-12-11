import { defineConfig } from 'vitest/config';

// One entry point for the whole repo, e.g. for the VS Code extension: every workspace with tests is a project
// and keeps resolving its own setup. Add 'frontend' and 'cli' once they have tests
export default defineConfig({
  test: {
    projects: ['core'],
  },
});
