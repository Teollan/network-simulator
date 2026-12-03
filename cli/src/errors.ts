export const EXIT_CODE = {
  FAILURE: 1, // the input or the run went wrong
  USAGE: 2, // the command line itself is wrong
} as const;

export type ExitCode = typeof EXIT_CODE[keyof typeof EXIT_CODE];

export class CliError extends Error {
  readonly exitCode: ExitCode;

  constructor(message: string, exitCode: ExitCode = EXIT_CODE.FAILURE) {
    super(message);
    this.exitCode = exitCode;
  }
}
