import { StateGraph, START, END } from "@langchain/langgraph";
import { AgentStateAnnotation } from "./state";
import { extractNode } from "./nodes/extract";
import { verifyNode } from "./nodes/verify";
import { routeNode } from "./nodes/route";

// Construct linear 3-node graph: extract -> verify -> route
export function buildAgentGraph() {
  const workflow = new StateGraph(AgentStateAnnotation)
    .addNode("extract", extractNode)
    .addNode("verify", verifyNode)
    .addNode("route", routeNode)
    .addEdge(START, "extract")
    .addEdge("extract", "verify")
    .addEdge("verify", "route")
    .addEdge("route", END);

  return workflow.compile();
}
