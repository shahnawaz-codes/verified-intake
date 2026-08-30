import { Annotation } from "@langchain/langgraph";
import { TrajectoryEvent } from "../trajectory";

export interface ExtractedFields {
  contactName?: string;
  contactEmail?: string;
  roleOfInterest?: string;
  source?: string;
  nextAction?: string;
}

export const AgentStateAnnotation = Annotation.Root({
  emailId: Annotation<string>(),
  emailRaw: Annotation<string>(),
  extractedFields: Annotation<ExtractedFields>({
    reducer: (curr, next) => ({ ...curr, ...next }),
    default: () => ({}),
  }),
  fieldConfidence: Annotation<Record<string, number>>({
    reducer: (curr, next) => ({ ...curr, ...next }),
    default: () => ({}),
  }),
  overallConfidence: Annotation<number>({
    reducer: (_, next) => next,
    default: () => 0,
  }),
  verificationNotes: Annotation<string[]>({
    reducer: (curr, next) => [...curr, ...next],
    default: () => [],
  }),
  decision: Annotation<"auto_commit" | "escalate">({
    reducer: (_, next) => next,
    default: () => "escalate",
  }),
  trajectory: Annotation<TrajectoryEvent[]>({
    reducer: (curr, next) => [...curr, ...next],
    default: () => [],
  }),
});

export type AgentStateType = typeof AgentStateAnnotation.State;
