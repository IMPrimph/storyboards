/** Progress reporting shared by the pipeline engine and the job worker. */
export interface ProgressEvent {
  current: number;
  total: number;
  message: string;
}

export type ProgressReporter = (e: ProgressEvent) => void;
