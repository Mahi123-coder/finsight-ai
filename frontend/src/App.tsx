
import { useEffect, useRef, useState } from "react";
import { motion, useReducedMotion } from "framer-motion";
import jsPDF from "jspdf";
import autoTable from "jspdf-autotable";

import {
  LayoutDashboard,
  FileText,
  BrainCircuit,
  ChartNoAxesCombined,
  GitCompareArrows,
  Settings,
  Search,
  Bell,
  ArrowUpRight,
  Upload,
  Sparkles,
  ChevronRight,
  Clock3,
  MoreHorizontal,
  ShieldCheck,
  TrendingUp,
  Activity,
  Plus,
  X,
} from "lucide-react";

import {
  BarChart,
  Bar,
  XAxis,
  YAxis,
  Tooltip,
  ResponsiveContainer,
  CartesianGrid,
} from "recharts";

import ReactMarkdown from "react-markdown";
import remarkGfm from "remark-gfm";
import remarkMath from "remark-math";
import rehypeKatex from "rehype-katex";
import "katex/dist/katex.min.css";

import "./App.css";

function AnimatedNumber({ value }: { value: number }) {
  const reduceMotion = useReducedMotion();
  const [displayValue, setDisplayValue] = useState(reduceMotion ? value : 0);

  useEffect(() => {
    if (reduceMotion) {
      setDisplayValue(value);
      return;
    }
    let frame = 0;
    const start = performance.now();
    const duration = 850;
    const tick = (now: number) => {
      const progress = Math.min((now - start) / duration, 1);
      const eased = 1 - Math.pow(1 - progress, 3);
      setDisplayValue(Math.round(value * eased));
      if (progress < 1) frame = requestAnimationFrame(tick);
    };
    frame = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(frame);
  }, [value, reduceMotion]);

  return <>{displayValue.toLocaleString("en-IN")}</>;
}

function AgentThinking({ agent }: { agent: boolean }) {
  return (
    <motion.div
      className={`agent-thinking ${agent ? "agent-thinking-active" : ""}`}
      initial={{ opacity: 0, y: 8 }}
      animate={{ opacity: 1, y: 0 }}
      exit={{ opacity: 0, y: -5 }}
      role="status"
      aria-live="polite"
    >
      <div className="thinking-network" aria-hidden="true">
        <span /><span /><span /><span /><span /><i /><i /><i />
      </div>
      <div>
        <strong>{agent ? "Financial agent is working" : "FinSight AI is thinking"}</strong>
        <p>{agent ? "Reviewing your request, selecting tools and checking the report…" : "Retrieving relevant report context…"}</p>
      </div>
      <span className="thinking-dots"><i /><i /><i /></span>
    </motion.div>
  );
}

const API_BASE_URL = "https://finsight-ai-backend-utb0.onrender.com";

interface FinancialDocument {
  id: number;
  filename: string;
  company_name: string;
  fiscal_year: number;
  page_count: number;
  status: string;
  created_at: string;
}

interface FinancialMetric {
  metric_name: string;
  value: number | null;
  currency: string | null;
  unit: string | null;
  period: string | null;
  source_text: string | null;
  page_number: number | null;
}

interface DocumentMetricsResponse {
  document_id: number;
  company_name: string;
  fiscal_year: number | null;
  total_metrics: number;
  metrics: FinancialMetric[];
}

interface FinancialRisk {
  category: string;
  severity: string;
  title: string;
  description: string;
  evidence: string;
  page_number: number | null;
  recommended_review: string;
}

interface QASource {
  page_number: number;
  chunk_index: number;
  similarity_score: number;
}

interface ChatMessage {
  role: "user" | "assistant";
  content: string;
  sources?: QASource[];
  execution_steps?: string[];
}


interface ComparisonMetric {
  key: string;
  label: string;
  left_value: number;
  right_value: number;
  left_currency: string | null;
  right_currency: string | null;
  left_unit: string | null;
  right_unit: string | null;
  comparable: boolean;
  difference: number | null;
  percentage_difference: number | null;
  left_page: number | null;
  right_page: number | null;
}

interface ComparisonResponse {
  left: { id: number; company_name: string; filename: string; fiscal_year: number | null };
  right: { id: number; company_name: string; filename: string; fiscal_year: number | null };
  comparisons: ComparisonMetric[];
  ratios: { left_net_profit_margin: number | null; right_net_profit_margin: number | null };
  warnings: string[];
  message: string;
}

interface RiskAnalysisResponse {
  document_id: number;
  filename: string;
  company_name: string;
  fiscal_year: number | null;
  overall_risk_level: string;
  executive_summary: string;
  risks: FinancialRisk[];
}

// Render complete Markdown and LaTeX returned by the AI services.
function MarkdownAnswer({ content }: { content: string }) {
  return (
    <div className="markdown-answer">
      <style>{`
        .markdown-answer { overflow-wrap: anywhere; }
        .markdown-answer h1, .markdown-answer h2, .markdown-answer h3,
        .markdown-answer h4 { color: #e4eaff; line-height: 1.35; margin: 18px 0 9px; font-weight: 750; }
        .markdown-answer h1 { font-size: 21px; }
        .markdown-answer h2 { font-size: 18px; }
        .markdown-answer h3 { font-size: 15px; }
        .markdown-answer h4 { font-size: 14px; }
        .markdown-answer p { margin: 0 0 11px; }
        .markdown-answer ul, .markdown-answer ol { margin: 8px 0 13px; padding-left: 24px; }
        .markdown-answer li { margin: 5px 0; padding-left: 3px; }
        .markdown-answer strong { color: #eef2ff; font-weight: 700; }
        .markdown-answer em { color: #cbd5e1; }
        .markdown-answer hr { border: 0; border-top: 1px solid #39435e; margin: 17px 0; }
        .markdown-answer blockquote { margin: 12px 0; padding: 8px 14px; border-left: 3px solid #8067e8; color: #aeb9d0; background: rgba(128,103,232,.07); }
        .markdown-answer code { background: rgba(101,133,255,.13); color: #cbd5ff; padding: 2px 5px; border-radius: 4px; font-size: .92em; }
        .markdown-answer pre { overflow-x: auto; padding: 12px; border-radius: 8px; background: #0d1424; }
        .markdown-answer pre code { padding: 0; background: transparent; }
        .markdown-answer table { width: 100%; border-collapse: collapse; margin: 12px 0; display: block; overflow-x: auto; }
        .markdown-answer th, .markdown-answer td { border: 1px solid #39435e; padding: 8px 10px; text-align: left; }
        .markdown-answer th { background: rgba(101,133,255,.12); color: #e4eaff; }
        .markdown-answer a { color: #a5b8ff; text-decoration: underline; }
        .markdown-answer .katex-display { overflow-x: auto; overflow-y: hidden; padding: 5px 0; }
      `}</style>
      <ReactMarkdown
        remarkPlugins={[remarkGfm, remarkMath]}
        rehypePlugins={[rehypeKatex]}
      >
        {content.replace(/\r\n?/g, "\n")}
      </ReactMarkdown>
    </div>
  );
}

function markdownToPlainText(markdown: string) {
  return markdown
    .replace(/```[\s\S]*?```/g, (block) => block.replace(/```[a-zA-Z]*\n?/g, "").replace(/```/g, ""))
    .replace(/^#{1,6}\s+/gm, "")
    .replace(/\*\*(.*?)\*\*/g, "$1")
    .replace(/__(.*?)__/g, "$1")
    .replace(/\*(.*?)\*/g, "$1")
    .replace(/_(.*?)_/g, "$1")
    .replace(/`([^`]+)`/g, "$1")
    .replace(/^\s*[-*+]\s+/gm, "• ")
    .replace(/^\s*\d+\.\s+/gm, "• ")
    .replace(/\[([^\]]+)\]\([^)]+\)/g, "$1")
    .trim();
}

function findMetric(metrics: FinancialMetric[], names: string[]) {
  return metrics.find((metric) => names.includes(metric.metric_name.toLowerCase()));
}

function formatFinancialValue(value: number | null | undefined, currency: string | null, unit: string | null) {
  if (value == null || !Number.isFinite(value)) return "—";
  return `${currency || ""} ${value.toLocaleString("en-US", { maximumFractionDigits: 2 })} ${unit || ""}`.trim();
}

function getDocumentColor(name: string) {
  const colors = ["blue", "purple", "pink"];
  const total = name.split("").reduce((sum, char) => sum + char.charCodeAt(0), 0);
  return colors[total % colors.length];
}

function formatDate(dateString: string) {
  if (!dateString) return "Date unavailable";

  const date = new Date(dateString);

  if (Number.isNaN(date.getTime())) return "Date unavailable";

  return date.toLocaleDateString("en-IN", {
    day: "numeric",
    month: "short",
    year: "numeric",
  });
}

function App() {
  const [documents, setDocuments] = useState<FinancialDocument[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [uploading, setUploading] = useState(false);
  const [uploadMessage, setUploadMessage] = useState("");
  const [uploadError, setUploadError] = useState("");
  const [selectedDocumentId, setSelectedDocumentId] = useState<number | "">("");
  const [financialMetrics, setFinancialMetrics] = useState<FinancialMetric[]>([]);
  const [metricsLoading, setMetricsLoading] = useState(false);
  const [metricsError, setMetricsError] = useState("");
  const [extractingMetrics, setExtractingMetrics] = useState(false);
  const [riskAnalysis, setRiskAnalysis] = useState<RiskAnalysisResponse | null>(null);
  const [riskLoading, setRiskLoading] = useState(false);
  const [riskError, setRiskError] = useState("");
  const [chatMessages, setChatMessages] = useState<ChatMessage[]>([]);
  const [assistantMode, setAssistantMode] = useState<"chat" | "agent">("chat");
  const [chatQuestion, setChatQuestion] = useState("");
  const [chatLoading, setChatLoading] = useState(false);
  const [chatError, setChatError] = useState("");
  const [pdfViewer, setPdfViewer] = useState<{ page: number; documentId: number } | null>(null);
  const [selectedAnalyticsMetric, setSelectedAnalyticsMetric] = useState("all");
  const [financialInsights, setFinancialInsights] = useState("");
  const [insightsLoading, setInsightsLoading] = useState(false);
  const [insightsError, setInsightsError] = useState("");
  const [comparisonLeftId, setComparisonLeftId] = useState<number | "">("");
  const [comparisonRightId, setComparisonRightId] = useState<number | "">("");
  const [comparisonResult, setComparisonResult] = useState<ComparisonResponse | null>(null);
  const [comparisonLoading, setComparisonLoading] = useState(false);
  const [comparisonError, setComparisonError] = useState("");
  const [comparisonInsights, setComparisonInsights] = useState("");
  const [comparisonInsightsLoading, setComparisonInsightsLoading] = useState(false);
  const [comparisonInsightsError, setComparisonInsightsError] = useState("");

  const fileInputRef = useRef<HTMLInputElement>(null);

  // Fetch documents from the FastAPI backend
  const fetchDocuments = async () => {
    try {
      setError("");

      const response = await fetch(`${API_BASE_URL}/api/documents/`);

      if (!response.ok) {
        throw new Error(`Unable to fetch documents (${response.status})`);
      }

      const data: FinancialDocument[] = await response.json();

      setDocuments(data);
    } catch (err) {
      console.error("Document fetching error:", err);
      setError(
        "Unable to load documents. Please check whether the backend is running."
      );
    } finally {
      setLoading(false);
    }
  };

  const fetchDocumentMetrics = async (documentId: number) => {
    setMetricsLoading(true);
    setMetricsError("");

    try {
      const response = await fetch(
        `${API_BASE_URL}/api/documents/${documentId}/metrics`
      );

      if (!response.ok) {
        throw new Error(`Unable to load metrics (${response.status}).`);
      }

      const data: DocumentMetricsResponse = await response.json();
      setFinancialMetrics(Array.isArray(data.metrics) ? data.metrics : []);
    } catch (err) {
      console.error("Financial metrics fetching error:", err);
      setFinancialMetrics([]);
      setMetricsError(
        err instanceof Error ? err.message : "Unable to load financial metrics."
      );
    } finally {
      setMetricsLoading(false);
    }
  };

  // Load documents when the dashboard opens
  useEffect(() => {
    fetchDocuments();
  }, []);

  // Select the latest document when the document list becomes available.
  useEffect(() => {
    if (documents.length > 0 && selectedDocumentId === "") {
      setSelectedDocumentId(documents[0].id);
    }
  }, [documents, selectedDocumentId]);

  // Pick two different companies from the same fiscal year as a useful comparison default.
  useEffect(() => {
    if (documents.length < 2 || comparisonLeftId !== "" || comparisonRightId !== "") return;

    const normalizeCompany = (name: string) => name.toLowerCase().replace(/\.inc\.?/g, "").replace(/[^a-z0-9]/g, "");
    let pair: [FinancialDocument, FinancialDocument] | null = null;

    for (let i = 0; i < documents.length && !pair; i += 1) {
      for (let j = i + 1; j < documents.length; j += 1) {
        const first = documents[i];
        const second = documents[j];
        if (first.fiscal_year && first.fiscal_year === second.fiscal_year && normalizeCompany(first.company_name) !== normalizeCompany(second.company_name)) {
          pair = [first, second];
          break;
        }
      }
    }

    if (pair) {
      setComparisonLeftId(pair[0].id);
      setComparisonRightId(pair[1].id);
    } else {
      setComparisonLeftId(documents[0].id);
      setComparisonRightId(documents[1].id);
    }
  }, [documents, comparisonLeftId, comparisonRightId]);

  // Load saved financial metrics whenever the selected document changes.
  useEffect(() => {
    setRiskAnalysis(null);
    setRiskError("");
    setChatMessages([]);
    setChatError("");
    setFinancialInsights("");
    setInsightsError("");
    if (selectedDocumentId !== "") {
      fetchDocumentMetrics(selectedDocumentId);
    } else {
      setFinancialMetrics([]);
    }
  }, [selectedDocumentId]);

  const handleCompareCompanies = async () => {
    if (comparisonLeftId === "" || comparisonRightId === "") {
      setComparisonError("Select two financial reports to compare.");
      return;
    }
    if (comparisonLeftId === comparisonRightId) {
      setComparisonError("Choose two different reports.");
      return;
    }

    setComparisonLoading(true);
    setComparisonError("");
    setComparisonResult(null);

    try {
      const response = await fetch(`${API_BASE_URL}/api/comparison/compare`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          left_document_id: Number(comparisonLeftId),
          right_document_id: Number(comparisonRightId),
        }),
      });
      const result = await response.json();
      if (!response.ok) throw new Error(result.detail || "Company comparison failed.");
      setComparisonResult(result as ComparisonResponse);
      setComparisonInsights("");
      setComparisonInsightsError("");
    } catch (err) {
      console.error("Company comparison error:", err);
      setComparisonError(err instanceof Error ? err.message : "Unable to compare these reports.");
    } finally {
      setComparisonLoading(false);
    }
  };

  const handleGenerateComparisonInsights = async () => {
    if (comparisonLeftId === "" || comparisonRightId === "" || comparisonInsightsLoading) return;
    if (comparisonLeftId === comparisonRightId) {
      setComparisonInsightsError("Choose two different reports.");
      return;
    }

    setComparisonInsightsLoading(true);
    setComparisonInsightsError("");
    setComparisonInsights("");

    try {
      const response = await fetch(`${API_BASE_URL}/api/comparison/insights`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          left_document_id: Number(comparisonLeftId),
          right_document_id: Number(comparisonRightId),
        }),
      });
      const result = await response.json();
      if (!response.ok) {
        throw new Error(result.detail || "AI comparison insight generation failed.");
      }
      if (typeof result.insights !== "string" || !result.insights.trim()) {
        throw new Error("The AI service returned an empty comparison report.");
      }
      setComparisonInsights(result.insights);
    } catch (err) {
      console.error("Comparison insights error:", err);
      setComparisonInsightsError(
        err instanceof Error ? err.message : "Unable to generate AI comparison insights."
      );
    } finally {
      setComparisonInsightsLoading(false);
    }
  };

  const handleDownloadComparisonPdf = () => {
    if (!comparisonResult) return;

    const pdf = new jsPDF({ orientation: "landscape", unit: "mm", format: "a4" });
    const pageWidth = pdf.internal.pageSize.getWidth();
    const margin = 14;
    const leftName = comparisonResult.left.company_name || "First company";
    const rightName = comparisonResult.right.company_name || "Second company";
    const reportDate = new Date().toLocaleDateString("en-IN", {
      day: "2-digit",
      month: "short",
      year: "numeric",
    });

    pdf.setFillColor(17, 24, 39);
    pdf.rect(0, 0, pageWidth, 39, "F");
    pdf.setTextColor(255, 255, 255);
    pdf.setFont("helvetica", "bold");
    pdf.setFontSize(20);
    pdf.text("FinSight AI", margin, 16);
    pdf.setFontSize(11);
    pdf.setFont("helvetica", "normal");
    pdf.text("Company Financial Comparison Report", margin, 25);
    pdf.setFontSize(9);
    pdf.text(`Generated on ${reportDate}`, pageWidth - margin, 25, { align: "right" });

    let y = 49;
    pdf.setTextColor(35, 45, 65);
    pdf.setFont("helvetica", "bold");
    pdf.setFontSize(13);
    pdf.text("Companies compared", margin, y);
    y += 8;

    pdf.setFont("helvetica", "normal");
    pdf.setFontSize(10);
    pdf.text(`${leftName}  |  FY ${comparisonResult.left.fiscal_year ?? "N/A"}`, margin, y);
    pdf.text(`${rightName}  |  FY ${comparisonResult.right.fiscal_year ?? "N/A"}`, pageWidth / 2, y);
    y += 10;

    pdf.setFont("helvetica", "bold");
    pdf.setFontSize(11);
    pdf.text("Net profit margin", margin, y);
    y += 6;

    pdf.setFont("helvetica", "normal");
    pdf.setFontSize(10);
    const leftMargin = comparisonResult.ratios.left_net_profit_margin;
    const rightMargin = comparisonResult.ratios.right_net_profit_margin;
    pdf.text(`${leftName}: ${leftMargin == null ? "Not available" : `${leftMargin.toFixed(2)}%`}`, margin, y);
    pdf.text(`${rightName}: ${rightMargin == null ? "Not available" : `${rightMargin.toFixed(2)}%`}`, pageWidth / 2, y);
    y += 9;

    const formatPdfAmount = (value: number | null, currency: string | null, unit: string | null) => {
      if (value == null || !Number.isFinite(value)) return "—";
      return `${currency || ""} ${value.toLocaleString("en-US", { maximumFractionDigits: 2 })} ${unit || ""}`.trim();
    };

    autoTable(pdf, {
      startY: y,
      head: [[
        "Metric",
        leftName,
        rightName,
        "Difference",
        "% difference",
        "Status",
        "Source pages",
      ]],
      body: comparisonResult.comparisons.map((item) => [
        item.label,
        formatPdfAmount(item.left_value, item.left_currency, item.left_unit),
        formatPdfAmount(item.right_value, item.right_currency, item.right_unit),
        item.comparable ? formatPdfAmount(item.difference, item.left_currency, item.left_unit) : "—",
        item.comparable && item.percentage_difference != null
          ? `${item.percentage_difference.toFixed(2)}%`
          : "—",
        item.comparable ? "Comparable" : "Check units",
        `${item.left_page ?? "—"} / ${item.right_page ?? "—"}`,
      ]),
      theme: "grid",
      headStyles: { fillColor: [45, 61, 96], textColor: [255, 255, 255], fontStyle: "bold" },
      styles: { font: "helvetica", fontSize: 8, cellPadding: 3, overflow: "linebreak" },
      alternateRowStyles: { fillColor: [245, 247, 251] },
      margin: { left: margin, right: margin },
    });

    let nextY = (pdf as any).lastAutoTable.finalY + 10;
    const addSection = (heading: string, body: string) => {
      const cleaned = body.trim();
      if (!cleaned) return;

      const lines = pdf.splitTextToSize(cleaned, pageWidth - margin * 2);
      const neededHeight = 9 + lines.length * 5;
      if (nextY + neededHeight > pdf.internal.pageSize.getHeight() - 14) {
        pdf.addPage();
        nextY = 18;
      }

      pdf.setFont("helvetica", "bold");
      pdf.setFontSize(11);
      pdf.setTextColor(35, 45, 65);
      pdf.text(heading, margin, nextY);
      nextY += 6;

      pdf.setFont("helvetica", "normal");
      pdf.setFontSize(9);
      pdf.setTextColor(65, 75, 95);
      const availableLines = pdf.splitTextToSize(cleaned, pageWidth - margin * 2);
      availableLines.forEach((line: string) => {
        if (nextY > pdf.internal.pageSize.getHeight() - 14) {
          pdf.addPage();
          nextY = 18;
        }
        pdf.text(line, margin, nextY);
        nextY += 5;
      });
      nextY += 5;
    };

    addSection("Comparison summary", comparisonResult.message || "");
    if (comparisonResult.warnings.length > 0) {
      addSection("Warnings and limitations", comparisonResult.warnings.map((warning) => `• ${warning}`).join("\\n"));
    }
    if (comparisonInsights.trim()) {
      addSection("AI comparison insights", markdownToPlainText(comparisonInsights));
    } else {
      addSection("AI comparison insights", "AI-generated comparison insights were not included in this export.");
    }

    const pageCount = pdf.getNumberOfPages();
    for (let page = 1; page <= pageCount; page += 1) {
      pdf.setPage(page);
      pdf.setFont("helvetica", "normal");
      pdf.setFontSize(8);
      pdf.setTextColor(125, 135, 150);
      pdf.text(`FinSight AI · Confidential analysis · Page ${page} of ${pageCount}`, pageWidth - margin, pdf.internal.pageSize.getHeight() - 7, { align: "right" });
    }

    const safeLeft = leftName.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");
    const safeRight = rightName.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");
    pdf.save(`finsight-comparison-${safeLeft}-vs-${safeRight}.pdf`);
  };

  const handleAnalyzeRisks = async () => {
    if (selectedDocumentId === "") return;

    setRiskLoading(true);
    setRiskError("");
    setRiskAnalysis(null);

    try {
      const response = await fetch(
        `${API_BASE_URL}/api/risk/${selectedDocumentId}/analyze`,
        { method: "POST" }
      );
      const result = await response.json();

      if (!response.ok) {
        throw new Error(result.detail || "Risk analysis failed.");
      }

      setRiskAnalysis({
        ...result,
        risks: Array.isArray(result.risks) ? result.risks : [],
      });
    } catch (err) {
      console.error("Financial risk analysis error:", err);
      setRiskError(
        err instanceof Error ? err.message : "Unable to analyze financial risks."
      );
    } finally {
      setRiskLoading(false);
    }
  };

  const handleGenerateInsights = async () => {
    if (selectedDocumentId === "" || insightsLoading) return;

    setInsightsLoading(true);
    setInsightsError("");

    try {
      const response = await fetch(
        `${API_BASE_URL}/api/documents/${selectedDocumentId}/generate-insights`,
        { method: "POST" }
      );
      const result = await response.json();

      if (!response.ok) {
        throw new Error(result.detail || result.message || "Insight generation failed.");
      }

      setFinancialInsights(
        typeof result.insights === "string"
          ? result.insights
          : JSON.stringify(result.insights ?? result, null, 2)
      );
    } catch (err) {
      console.error("Financial insights generation error:", err);
      setInsightsError(
        err instanceof Error ? err.message : "Unable to generate financial insights."
      );
    } finally {
      setInsightsLoading(false);
    }
  };

  const handleAskQuestion = async (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const question = chatQuestion.trim();
    if (!question || selectedDocumentId === "" || chatLoading) return;

    setChatMessages((previous) => [...previous, { role: "user", content: question }]);
    setChatQuestion("");
    setChatLoading(true);
    setChatError("");

    const historyForRequest = chatMessages.slice(-8).map((message) => ({
      role: message.role,
      content: message.content,
    }));

    try {
      const isAgentMode = assistantMode === "agent";
      const endpoint = isAgentMode ? "/api/qa/agent/ask" : "/api/qa/ask";
      const requestBody = isAgentMode
        ? {
            question,
            document_id: selectedDocumentId,
          }
        : {
            question,
            document_id: selectedDocumentId,
            conversation_history: historyForRequest,
          };

      const response = await fetch(`${API_BASE_URL}${endpoint}`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(requestBody),
      });
      const result = await response.json();

      if (!response.ok || result.success === false) {
        throw new Error(result.detail || result.error || "Unable to get an answer.");
      }

      setChatMessages((previous) => [
        ...previous,
        {
          role: "assistant",
          content: result.answer || "The assistant did not return an answer.",
          sources: Array.isArray(result.sources) ? result.sources : [],
          execution_steps: Array.isArray(result.execution_steps) ? result.execution_steps : [],
        },
      ]);
    } catch (err) {
      console.error(`${assistantMode === "agent" ? "Financial agent" : "Financial Q&A"} error:`, err);
      setChatError(err instanceof Error ? err.message : "Unable to get an answer.");
    } finally {
      setChatLoading(false);
    }
  };

  const handleExtractMetrics = async () => {
    if (selectedDocumentId === "") return;

    setExtractingMetrics(true);
    setMetricsError("");

    try {
      const response = await fetch(
        `${API_BASE_URL}/api/documents/${selectedDocumentId}/extract-metrics`,
        { method: "POST" }
      );
      const result = await response.json();

      if (!response.ok) {
        throw new Error(result.detail || "Metric extraction failed.");
      }

      await fetchDocumentMetrics(selectedDocumentId);
    } catch (err) {
      console.error("Metric extraction error:", err);
      setMetricsError(
        err instanceof Error ? err.message : "Metric extraction failed."
      );
    } finally {
      setExtractingMetrics(false);
    }
  };

  // Open the file picker
  const handleUploadClick = () => {
    setUploadMessage("");
    setUploadError("");
    fileInputRef.current?.click();
  };

  // Upload a PDF to FastAPI
  const handleFileUpload = async (
    event: React.ChangeEvent<HTMLInputElement>
  ) => {
    const file = event.target.files?.[0];

    if (!file) return;

    if (file.type !== "application/pdf" && !file.name.toLowerCase().endsWith(".pdf")) {
      setUploadError("Please select a valid PDF file.");
      event.target.value = "";
      return;
    }

    setUploading(true);
    setUploadMessage("");
    setUploadError("");

    try {
      const formData = new FormData();

      const companyName = file.name.replace(/\.pdf$/i, "");
      const fiscalYear = new Date().getFullYear();

      formData.append("file", file);
      formData.append("company_name", companyName);
      formData.append("fiscal_year", String(fiscalYear));

      const response = await fetch(
        `${API_BASE_URL}/api/documents/upload`,
        {
          method: "POST",
          body: formData,
        }
      );

      const result = await response.json();

      if (!response.ok) {
        throw new Error(
          result.detail || result.message || "PDF upload failed."
        );
      }

      setUploadMessage(
        `${result.filename || file.name} uploaded successfully!`
      );

      // Refresh the document list after successful upload
      await fetchDocuments();
    } catch (err) {
      console.error("Upload error:", err);

      setUploadError(
        err instanceof Error
          ? err.message
          : "Something went wrong while uploading the PDF."
      );
    } finally {
      setUploading(false);
      event.target.value = "";
    }
  };

  const goToDashboardSection = (sectionId: string) => {
    document.getElementById(sectionId)?.scrollIntoView({
      behavior: "smooth",
      block: "start",
    });
  };

  // Calculate real dashboard statistics
  const totalDocuments = documents.length;

  const totalCompanies = new Set(
    documents
      .map((doc) => doc.company_name?.trim().toLowerCase())
      .filter(Boolean)
  ).size;

  return (
    <div className="app-shell">
      <aside className="sidebar">
        <div className="brand">
          <div className="brand-icon">
            <Activity size={23} />
          </div>

          <div>
            <h2>
              FinSight<span> AI</span>
            </h2>
            <p>FINANCIAL INTELLIGENCE</p>
          </div>
        </div>

        <div className="workspace-label">WORKSPACE</div>

        <nav className="nav-menu">
          <a className="nav-item active">
            <LayoutDashboard size={19} /> Dashboard
          </a>

          <a className="nav-item">
            <FileText size={19} /> Documents
          </a>

          <a className="nav-item" href="#ai-assistant">
            <BrainCircuit size={19} /> AI Assistant
            <span className="new-tag">AI</span>
          </a>

          <a className="nav-item">
            <ChartNoAxesCombined size={19} /> Risk Analysis
          </a>

          <a className="nav-item" href="#company-comparison">
            <GitCompareArrows size={19} /> Company Comparison
          </a>
        </nav>

        <div className="sidebar-bottom">
          <div className="upgrade-card">
            <div className="upgrade-icon">
              <Sparkles size={18} />
            </div>

            <h4>Intelligence, elevated.</h4>

            <p>
              Explore deeper insights from your financial data.
            </p>

            <button className="upgrade-button">
              Explore features <ArrowUpRight size={14} />
            </button>
          </div>

          <a className="nav-item">
            <Settings size={19} /> Settings
          </a>

          <div className="profile">
            <div className="avatar">A</div>

            <div className="profile-info">
              <strong>Workspace Owner</strong>
              <span>Personal workspace</span>
            </div>

            <MoreHorizontal size={19} />
          </div>
        </div>
      </aside>

      <main className="main-content">
        <header className="topbar">
          <div className="breadcrumb">
            Workspace <ChevronRight size={14} />{" "}
            <strong>Dashboard</strong>
          </div>

          <div className="topbar-actions">
            <div className="search-box">
              <Search size={17} />
              <input placeholder="Search anything..." />
            </div>

            <button className="icon-button">
              <Bell size={19} />
              <span className="notification-dot" />
            </button>

            <div className="top-avatar">A</div>
          </div>
        </header>

        <section className="dashboard-content">
          <motion.div className="welcome-row dashboard-enter" initial={{ opacity: 0, y: 14 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.55, ease: "easeOut" }}>
            <div>
              <div className="eyebrow">
                <Sparkles size={14} /> YOUR FINANCIAL COMMAND CENTER
              </div>

              <h1>
                Good evening<span>.</span>
              </h1>

              <p className="welcome-subtitle">
                Your financial intelligence, all in one place.
              </p>
            </div>

            <button
              className="primary-button"
              onClick={handleUploadClick}
              disabled={uploading}
            >
              <Plus size={17} />
              {uploading ? "Uploading..." : "Add document"}
            </button>
          </motion.div>

          <input
            ref={fileInputRef}
            type="file"
            accept=".pdf,application/pdf"
            style={{ display: "none" }}
            onChange={handleFileUpload}
          />

          {uploadMessage && (
            <div
              style={{
                padding: "12px 16px",
                marginBottom: "18px",
                borderRadius: "10px",
                background: "rgba(101, 133, 255, 0.12)",
                color: "#a5b8ff",
                fontSize: "14px",
              }}
            >
              {uploadMessage}
            </div>
          )}

          {uploadError && (
            <div
              style={{
                padding: "12px 16px",
                marginBottom: "18px",
                borderRadius: "10px",
                background: "rgba(255, 100, 120, 0.12)",
                color: "#ff9aaa",
                fontSize: "14px",
              }}
            >
              {uploadError}
            </div>
          )}

          <div className="section-heading">
            <div>
              <h2>Overview</h2>
              <p>A snapshot of your financial workspace</p>
            </div>

            <span className="date-filter">
              <Clock3 size={15} /> Last 12 months
            </span>
          </div>

          <motion.div className="stats-grid" initial="hidden" animate="visible" variants={{ hidden: {}, visible: { transition: { staggerChildren: 0.09 } } }}>
            <motion.div role="button" tabIndex={0} aria-label="View recent documents" onClick={() => goToDashboardSection("recent-documents")} onKeyDown={(event) => { if (event.key === "Enter" || event.key === " ") { event.preventDefault(); goToDashboardSection("recent-documents"); } }} className="stat-card stat-card-animated stat-card-clickable" title="View recent documents" variants={{ hidden: { opacity: 0, y: 18 }, visible: { opacity: 1, y: 0, transition: { duration: 0.48, ease: "easeOut" } } }} whileHover={{ y: -5, transition: { duration: 0.18 } }}>
              <div className="stat-top">
                <span>Total documents</span>
                <div className="stat-icon blue">
                  <FileText size={19} />
                </div>
              </div>

              <h3>{loading ? "..." : <AnimatedNumber value={totalDocuments} />}</h3>

              <div className="stat-foot">
                <span className="trend neutral">Live data</span>
                <span>in your workspace</span>
              </div>
            </motion.div>

            <motion.div role="button" tabIndex={0} aria-label="Compare companies" onClick={() => goToDashboardSection("company-comparison")} onKeyDown={(event) => { if (event.key === "Enter" || event.key === " ") { event.preventDefault(); goToDashboardSection("company-comparison"); } }} className="stat-card stat-card-animated stat-card-clickable" title="Compare companies" variants={{ hidden: { opacity: 0, y: 18 }, visible: { opacity: 1, y: 0, transition: { duration: 0.48, ease: "easeOut" } } }} whileHover={{ y: -5, transition: { duration: 0.18 } }}>
              <div className="stat-top">
                <span>Companies analyzed</span>
                <div className="stat-icon violet">
                  <ChartNoAxesCombined size={19} />
                </div>
              </div>

              <h3>{loading ? "..." : <AnimatedNumber value={totalCompanies} />}</h3>

              <div className="stat-foot">
                <span className="trend neutral">From database</span>
                <span>unique companies</span>
              </div>
            </motion.div>

            <motion.div role="button" tabIndex={0} aria-label="Run risk analysis" onClick={() => { goToDashboardSection("risk-analysis"); if (selectedDocumentId !== "" && !riskLoading) void handleAnalyzeRisks(); }} onKeyDown={(event) => { if (event.key === "Enter" || event.key === " ") { event.preventDefault(); goToDashboardSection("risk-analysis"); if (selectedDocumentId !== "" && !riskLoading) void handleAnalyzeRisks(); } }} className="stat-card stat-card-animated stat-card-clickable" title="Open and run risk analysis" variants={{ hidden: { opacity: 0, y: 18 }, visible: { opacity: 1, y: 0, transition: { duration: 0.48, ease: "easeOut" } } }} whileHover={{ y: -5, transition: { duration: 0.18 } }}>
              <div className="stat-top">
                <span>Risk indicators</span>
                <div className="stat-icon pink">
                  <ShieldCheck size={19} />
                </div>
              </div>

              <h3>{riskAnalysis ? <AnimatedNumber value={riskAnalysis.risks.length} /> : "—"}</h3>

              <div className="stat-foot">
                <span className="trend neutral">{riskAnalysis ? riskAnalysis.overall_risk_level : "Not available"}</span>
                <span>{riskAnalysis ? "detected risks" : "analysis pending"}</span>
              </div>
            </motion.div>

            <motion.div role="button" tabIndex={0} aria-label="Generate financial insights" onClick={() => { goToDashboardSection("financial-insights"); if (selectedDocumentId !== "" && !insightsLoading) void handleGenerateInsights(); }} onKeyDown={(event) => { if (event.key === "Enter" || event.key === " ") { event.preventDefault(); goToDashboardSection("financial-insights"); if (selectedDocumentId !== "" && !insightsLoading) void handleGenerateInsights(); } }} className="stat-card stat-card-animated stat-card-clickable" title="Open and generate financial insights" variants={{ hidden: { opacity: 0, y: 18 }, visible: { opacity: 1, y: 0, transition: { duration: 0.48, ease: "easeOut" } } }} whileHover={{ y: -5, transition: { duration: 0.18 } }}>
              <div className="stat-top">
                <span>AI insights generated</span>
                <div className="stat-icon cyan">
                  <BrainCircuit size={19} />
                </div>
              </div>

              <h3>{financialInsights ? <AnimatedNumber value={1} /> : "—"}</h3>

              <div className="stat-foot">
                <span className="trend neutral">{financialInsights ? "Generated" : "Not available"}</span>
                <span>{financialInsights ? "financial report summary" : "analysis pending"}</span>
              </div>
            </motion.div>
          </motion.div>

          <div className="middle-grid">
            <div className="panel chart-panel">
              <div className="panel-heading">
                <div>
                  <h3>Financial performance</h3>
                  <p>Extracted figures from the selected financial report</p>
                </div>

                <div style={{ display: "flex", gap: "8px", alignItems: "center", flexWrap: "wrap" }}>
                  <select
                    value={selectedDocumentId}
                    onChange={(event) =>
                      setSelectedDocumentId(event.target.value ? Number(event.target.value) : "")
                    }
                    aria-label="Select financial document"
                    style={{ maxWidth: "190px", padding: "8px", borderRadius: "8px", background: "#171d2d", color: "#dce3f5", border: "1px solid #303a54" }}
                  >
                    <option value="">Select report</option>
                    {documents.map((doc) => (
                      <option key={doc.id} value={doc.id}>
                        {doc.company_name} · {doc.fiscal_year || "Year n/a"}
                      </option>
                    ))}
                  </select>
                  <button
                    className="text-button"
                    onClick={handleExtractMetrics}
                    disabled={selectedDocumentId === "" || extractingMetrics}
                  >
                    {extractingMetrics ? "Extracting..." : "Extract metrics"}
                  </button>
                </div>
              </div>

              <div className="chart-legend">
                <span>
                  <i className="legend-dot revenue-dot" /> Revenue
                </span>
                <span>
                  <i className="legend-dot expense-dot" /> Operating expenses
                </span>
              </div>

              {metricsLoading ? (
                <div className="chart-area" style={{ display: "grid", placeItems: "center", color: "#9aa6c1" }}>
                  Loading extracted financial metrics...
                </div>
              ) : metricsError ? (
                <div className="chart-area" style={{ display: "grid", placeItems: "center", color: "#ff9aaa", padding: "20px" }}>
                  {metricsError}
                </div>
              ) : (() => {
                  const revenue = financialMetrics.find((metric) => metric.metric_name === "revenue");
                  const expenses = financialMetrics.find((metric) => metric.metric_name === "operating_expenses");
                  const chartRows = [
                    ...(revenue?.value != null ? [{ metric: "Revenue", amount: Number(revenue.value) }] : []),
                    ...(expenses?.value != null ? [{ metric: "Operating expenses", amount: Number(expenses.value) }] : []),
                  ];
                  const unit = revenue?.unit || expenses?.unit || "";
                  const currency = revenue?.currency || expenses?.currency || "";

                  return chartRows.length > 0 ? (
                    <>
                      <div className="chart-area">
                        <ResponsiveContainer width="100%" height="100%">
                          <BarChart data={chartRows} barCategoryGap="35%">
                            <CartesianGrid stroke="#252c40" strokeDasharray="4 5" vertical={false} />
                            <XAxis dataKey="metric" stroke="#737d96" tickLine={false} axisLine={false} />
                            <YAxis stroke="#737d96" tickLine={false} axisLine={false} />
                            <Tooltip
                              cursor={false}
                              formatter={(value) => [`${currency} ${Number(value).toLocaleString("en-US")} ${unit}`, "Amount"]}
                              contentStyle={{ background: "#171d2d", border: "1px solid #303a54", borderRadius: "10px", color: "#fff" }}
                            />
                            <Bar dataKey="amount" fill="#6585ff" radius={[8, 8, 0, 0]} maxBarSize={72} />
                          </BarChart>
                        </ResponsiveContainer>
                      </div>
                      <div style={{ marginTop: "10px", color: "#9aa6c1", fontSize: "12px" }}>
                        {financialMetrics.find((metric) => metric.value != null)?.period || "Reported period"} · {currency} · {unit}
                      </div>
                      <div style={{ marginTop: "8px", display: "grid", gap: "6px" }}>
                        {chartRows.map((row) => {
                          const metric = financialMetrics.find((item) => (item.metric_name === "revenue" && row.metric === "Revenue") || (item.metric_name === "operating_expenses" && row.metric === "Operating expenses"));
                          return (
                            <div key={row.metric} style={{ color: "#aeb9d0", fontSize: "12px" }}>
                              {row.metric}: {currency} {row.amount.toLocaleString("en-US")} {unit}
                              {metric?.page_number != null ? ` · Source PDF page ${metric.page_number}` : ""}
                            </div>
                          );
                        })}
                      </div>
                    </>
                  ) : (
                    <div className="chart-area" style={{ display: "grid", placeItems: "center", color: "#9aa6c1", padding: "20px", textAlign: "center" }}>
                      No revenue or operating expense metrics are saved for this report yet. Select “Extract metrics” to analyze it.
                    </div>
                  );
                })()}
            </div>

            <div className="panel insight-panel">
              <div className="insight-heading">
                <div className="insight-spark">
                  <Sparkles size={19} />
                </div>

                <span>FIN SIGHT INTELLIGENCE</span>
              </div>

              <h3>Your next financial insight starts here.</h3>

              <p>
                Ask questions about uploaded financial reports and uncover
                meaningful information with AI-powered document analysis.
              </p>

              <div className="insight-example">
                <BrainCircuit size={17} />
                <span>What are the key financial risks?</span>
                <ArrowUpRight size={16} />
              </div>

              <div className="insight-example">
                <TrendingUp size={17} />
                <span>Summarize revenue performance</span>
                <ArrowUpRight size={16} />
              </div>

              <a className="insight-button" href="#ai-assistant" style={{ textDecoration: "none" }}>
                Open AI assistant <ChevronRight size={16} />
              </a>
            </div>
          </div>

          <section className="panel" style={{ marginTop: "22px", padding: "24px" }}>
            <div className="panel-heading" style={{ marginBottom: "18px" }}>
              <div>
                <h3><ChartNoAxesCombined size={19} style={{ display: "inline", verticalAlign: "middle", marginRight: "8px" }} />Financial insights & analytics</h3>
                <p>Calculated from verified metrics extracted from the selected report</p>
              </div>
              <span style={{ color: "#9aa6c1", fontSize: "12px" }}>{financialMetrics.length} extracted metrics</span>
            </div>
            {metricsLoading ? (
              <p style={{ color: "#9aa6c1" }}>Preparing financial analytics...</p>
            ) : financialMetrics.length === 0 ? (
              <p style={{ color: "#9aa6c1", fontSize: "13px" }}>Extract metrics from a report to unlock profitability calculations and financial insights.</p>
            ) : (() => {
              const revenueMetric = findMetric(financialMetrics, ["revenue", "total_revenue", "total_net_sales", "net_sales"]);
              const netIncomeMetric = findMetric(financialMetrics, ["net_income", "net_profit", "profit_after_tax"]);
              const expensesMetric = findMetric(financialMetrics, ["operating_expenses", "total_operating_expenses"]);
              const priorRevenueMetric = findMetric(financialMetrics, ["previous_year_revenue", "prior_year_revenue", "revenue_previous_year", "revenue_fy2023"]);
              const revenue = revenueMetric?.value == null ? null : Number(revenueMetric.value);
              const netIncome = netIncomeMetric?.value == null ? null : Number(netIncomeMetric.value);
              const expenses = expensesMetric?.value == null ? null : Number(expensesMetric.value);
              const priorRevenue = priorRevenueMetric?.value == null ? null : Number(priorRevenueMetric.value);
              const margin = revenue && netIncome != null ? (netIncome / revenue) * 100 : null;
              const growth = revenue != null && priorRevenue != null && priorRevenue !== 0 ? ((revenue - priorRevenue) / Math.abs(priorRevenue)) * 100 : null;
              const currency = revenueMetric?.currency || netIncomeMetric?.currency || expensesMetric?.currency || "";
              const unit = revenueMetric?.unit || netIncomeMetric?.unit || expensesMetric?.unit || "";
              const allRows = [
                ...(revenue != null ? [{ name: "Revenue", value: revenue }] : []),
                ...(netIncome != null ? [{ name: "Net income", value: netIncome }] : []),
                ...(expenses != null ? [{ name: "Operating expenses", value: expenses }] : []),
              ];
              const chartRows = selectedAnalyticsMetric === "all" ? allRows : allRows.filter((row) => row.name === selectedAnalyticsMetric);
              const insights: string[] = [];
              if (margin != null) insights.push(`Net profit margin is ${margin.toFixed(2)}%, calculated as net income divided by revenue.`);
              if (growth != null) insights.push(`Revenue ${growth >= 0 ? "grew" : "declined"} ${Math.abs(growth).toFixed(2)}% compared with the prior-year revenue figure stored in this report.`);
              if (revenue != null && expenses != null && revenue !== 0) insights.push(`Operating expenses represent ${((expenses / revenue) * 100).toFixed(2)}% of reported revenue.`);
              if (growth == null) insights.push("Year-over-year revenue growth is unavailable because a comparable prior-year revenue metric has not been extracted into the database yet.");
              return (
                <>
                  <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(175px, 1fr))", gap: "12px", marginBottom: "18px" }}>
                    <div style={{ background: "rgba(101,133,255,.09)", border: "1px solid #303a54", borderRadius: "11px", padding: "15px" }}>
                      <div style={{ color: "#9aa6c1", fontSize: "11px", marginBottom: "8px" }}>TOTAL REVENUE</div>
                      <div style={{ color: "#e4eaff", fontSize: "20px", fontWeight: 700 }}>{formatFinancialValue(revenue, currency, unit)}</div>
                    </div>
                    <div style={{ background: "rgba(166,139,250,.08)", border: "1px solid #303a54", borderRadius: "11px", padding: "15px" }}>
                      <div style={{ color: "#9aa6c1", fontSize: "11px", marginBottom: "8px" }}>NET INCOME</div>
                      <div style={{ color: "#e4eaff", fontSize: "20px", fontWeight: 700 }}>{formatFinancialValue(netIncome, currency, unit)}</div>
                    </div>
                    <div style={{ background: "rgba(101,133,255,.06)", border: "1px solid #303a54", borderRadius: "11px", padding: "15px" }}>
                      <div style={{ color: "#9aa6c1", fontSize: "11px", marginBottom: "8px" }}>NET PROFIT MARGIN</div>
                      <div style={{ color: "#e4eaff", fontSize: "20px", fontWeight: 700 }}>{margin == null ? "—" : `${margin.toFixed(2)}%`}</div>
                    </div>
                    <div style={{ background: "rgba(166,139,250,.06)", border: "1px solid #303a54", borderRadius: "11px", padding: "15px" }}>
                      <div style={{ color: "#9aa6c1", fontSize: "11px", marginBottom: "8px" }}>REVENUE GROWTH</div>
                      <div style={{ color: "#e4eaff", fontSize: "20px", fontWeight: 700 }}>{growth == null ? "—" : `${growth >= 0 ? "+" : ""}${growth.toFixed(2)}%`}</div>
                      <div style={{ color: "#8793ad", fontSize: "10px", marginTop: "5px" }}>{growth == null ? "Prior-year metric required" : "Year over year"}</div>
                    </div>
                  </div>
                  <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: "12px", flexWrap: "wrap", marginBottom: "8px" }}>
                    <strong style={{ color: "#dce3f5", fontSize: "13px" }}>Metric explorer</strong>
                    <select value={selectedAnalyticsMetric} onChange={(event) => setSelectedAnalyticsMetric(event.target.value)} aria-label="Choose metric to chart" style={{ padding: "8px 10px", borderRadius: "8px", background: "#171d2d", color: "#dce3f5", border: "1px solid #303a54" }}>
                      <option value="all">All available metrics</option>
                      {allRows.map((row) => <option key={row.name} value={row.name}>{row.name}</option>)}
                    </select>
                  </div>
                  <div style={{ height: "230px", width: "100%" }}>
                    <ResponsiveContainer width="100%" height="100%">
                      <BarChart data={chartRows} barCategoryGap="35%">
                        <CartesianGrid stroke="#252c40" strokeDasharray="4 5" vertical={false} />
                        <XAxis dataKey="name" stroke="#737d96" tickLine={false} axisLine={false} />
                        <YAxis stroke="#737d96" tickLine={false} axisLine={false} />
                        <Tooltip cursor={false} formatter={(value) => [`${currency} ${Number(value).toLocaleString("en-US")} ${unit}`, "Reported value"]} contentStyle={{ background: "#171d2d", border: "1px solid #303a54", borderRadius: "10px", color: "#fff" }} />
                        <Bar dataKey="value" fill="#8067e8" radius={[7, 7, 0, 0]} maxBarSize={76} />
                      </BarChart>
                    </ResponsiveContainer>
                  </div>
                  <div style={{ marginTop: "16px", borderTop: "1px solid #303a54", paddingTop: "14px" }}>
                    <div style={{ color: "#c2adff", fontSize: "11px", fontWeight: 700, letterSpacing: ".08em", marginBottom: "9px" }}>AUTOMATED FINANCIAL INSIGHTS</div>
                    <div style={{ display: "grid", gap: "8px" }}>
                      {insights.map((insight, index) => <div key={index} style={{ display: "flex", gap: "9px", alignItems: "flex-start", color: "#b9c4da", fontSize: "13px", lineHeight: 1.6 }}><Sparkles size={15} color="#a78bfa" style={{ flexShrink: 0, marginTop: "3px" }} />{insight}</div>)}
                    </div>
                  </div>
                  <p style={{ color: "#77839d", fontSize: "10px", margin: "12px 0 0" }}>Calculations use saved extracted metrics. Growth is shown only when a prior-year revenue metric is available; insights are descriptive, not investment advice.</p>
                </>
              );
            })()}
          </section>

          <motion.section id="ai-assistant" className="panel dashboard-enter" initial={{ opacity: 0, y: 18 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.55, delay: 0.12 }} style={{ marginTop: "22px", padding: "24px", scrollMarginTop: "24px" }}>
            <div className="panel-heading" style={{ marginBottom: "16px", alignItems: "flex-start" }}>
              <div>
                <h3><span className={`ai-orb ${chatLoading ? "ai-orb-active" : ""}`} aria-hidden="true"><BrainCircuit size={18} /></span>AI Financial Assistant</h3>
                <p>{assistantMode === "agent" ? "A tool-using financial agent that can retrieve metrics, search the report and calculate ratios" : "Ask questions grounded in the selected financial report"}</p>
              </div>
              <div style={{ display: "flex", alignItems: "center", gap: "12px", flexWrap: "wrap", justifyContent: "flex-end" }}>
                <span style={{ color: "#aeb9d0", fontSize: "12px" }}>{selectedDocumentId !== "" ? `Document #${selectedDocumentId}` : "Select a report first"}</span>
                <button type="button" onClick={() => { setChatMessages([]); setChatError(""); setChatQuestion(""); }} disabled={chatLoading || chatMessages.length === 0} style={{ border: "1px solid #39435e", background: "rgba(101,133,255,.08)", color: "#c4ceff", borderRadius: "8px", padding: "7px 10px", fontSize: "11px", cursor: chatLoading || chatMessages.length === 0 ? "not-allowed" : "pointer", opacity: chatMessages.length === 0 ? .45 : 1 }}>Clear chat</button>
              </div>
            </div>

            <div style={{ display: "flex", gap: "8px", padding: "5px", border: "1px solid #303a54", background: "rgba(12, 17, 29, .55)", borderRadius: "11px", width: "fit-content", maxWidth: "100%", marginBottom: "14px" }}>
              <button type="button" onClick={() => setAssistantMode("chat")} disabled={chatLoading} aria-pressed={assistantMode === "chat"} style={{ display: "inline-flex", alignItems: "center", gap: "7px", border: assistantMode === "chat" ? "1px solid rgba(101,133,255,.45)" : "1px solid transparent", background: assistantMode === "chat" ? "rgba(101,133,255,.18)" : "transparent", color: assistantMode === "chat" ? "#dce3ff" : "#9aa6c1", borderRadius: "8px", padding: "9px 12px", fontSize: "12px", fontWeight: 700, cursor: chatLoading ? "not-allowed" : "pointer" }}>
                <BrainCircuit size={15} /> Chat assistant
              </button>
              <button type="button" onClick={() => setAssistantMode("agent")} disabled={chatLoading} aria-pressed={assistantMode === "agent"} style={{ display: "inline-flex", alignItems: "center", gap: "7px", border: assistantMode === "agent" ? "1px solid rgba(166,139,250,.5)" : "1px solid transparent", background: assistantMode === "agent" ? "rgba(166,139,250,.18)" : "transparent", color: assistantMode === "agent" ? "#e3d8ff" : "#9aa6c1", borderRadius: "8px", padding: "9px 12px", fontSize: "12px", fontWeight: 700, cursor: chatLoading ? "not-allowed" : "pointer" }}>
                <Sparkles size={15} /> Financial agent
              </button>
            </div>

            <div style={{ display: "grid", gap: "12px", maxHeight: "420px", overflowY: "auto", padding: "4px 2px 12px" }}>
              {chatMessages.length === 0 && (
                <div style={{ border: "1px solid #303a54", borderRadius: "12px", padding: "18px", background: "rgba(23, 29, 45, 0.55)" }}>
                  <p style={{ color: "#dce3f5", margin: "0 0 8px", fontWeight: 600 }}>{assistantMode === "agent" ? "Your financial analysis agent is ready." : "Your report, ready for questions."}</p>
                  <p style={{ color: "#9aa6c1", fontSize: "13px", margin: 0 }}>{assistantMode === "agent" ? "Ask for financial metrics, ratio calculations or explanations. The agent can choose tools to retrieve data, search the PDF and calculate results." : "Ask a question, then follow up naturally. FinSight can use the recent conversation as context for your next question."}</p>
                </div>
              )}
              {chatMessages.map((message, index) => (
                <div key={`${message.role}-${index}`} style={{ justifySelf: message.role === "user" ? "end" : "stretch", maxWidth: message.role === "user" ? "85%" : "100%", padding: "14px 16px", borderRadius: "12px", background: message.role === "user" ? "rgba(101, 133, 255, 0.16)" : "rgba(23, 29, 45, 0.7)", border: "1px solid #303a54" }}>
                  <div style={{ color: message.role === "user" ? "#c9d5ff" : "#c2adff", fontSize: "11px", fontWeight: 700, marginBottom: "7px", textTransform: "uppercase" }}>{message.role === "user" ? "You" : assistantMode === "agent" ? "FinSight AI · Financial Agent" : "FinSight AI"}</div>
                  <div style={{ color: "#dce3f5", fontSize: "13px", lineHeight: 1.75 }}>
                    <MarkdownAnswer content={message.content} />
                  </div>
                  {message.execution_steps && message.execution_steps.length > 0 && (
                    <div style={{ marginTop: "13px", paddingTop: "11px", borderTop: "1px solid #303a54" }}>
                      <div style={{ display: "flex", alignItems: "center", gap: "7px", color: "#c2adff", fontSize: "10px", fontWeight: 800, letterSpacing: ".08em", marginBottom: "8px" }}>
                        <Sparkles size={13} /> AGENT EXECUTION TRACE
                      </div>
                      <div style={{ display: "flex", flexWrap: "wrap", gap: "7px" }}>
                        {message.execution_steps.map((step, stepIndex) => (
                          <motion.span key={`${step}-${stepIndex}`} initial={{ opacity: 0, scale: 0.88, y: 5 }} animate={{ opacity: 1, scale: 1, y: 0 }} transition={{ delay: stepIndex * 0.12, duration: 0.25 }} style={{ display: "inline-flex", alignItems: "center", gap: "5px", color: "#cbd5e1", background: "rgba(166,139,250,.10)", border: "1px solid rgba(166,139,250,.24)", borderRadius: "20px", padding: "6px 9px", fontSize: "10px" }}>
                            <span style={{ color: "#a78bfa" }}>✓</span>{step.replace(/^Executed tool:\s*/, "")}
                          </motion.span>
                        ))}
                      </div>
                    </div>
                  )}
                  {message.sources && message.sources.length > 0 && (() => {
                    const uniquePages = Array.from(
                      new Map(message.sources.filter((source) => Number.isFinite(source.page_number)).map((source) => [source.page_number, source])).values()
                    ).sort((a, b) => a.page_number - b.page_number);
                    return (
                      <div style={{ marginTop: "13px", paddingTop: "11px", borderTop: "1px solid #303a54" }}>
                        <div style={{ color: "#9aa6c1", fontSize: "10px", fontWeight: 700, letterSpacing: ".08em", marginBottom: "8px" }}>SOURCES · {uniquePages.length} {uniquePages.length === 1 ? "PAGE" : "PAGES"}</div>
                        <div style={{ display: "flex", flexWrap: "wrap", gap: "7px" }}>
                          {uniquePages.map((source) => (
                            <button
                              key={source.page_number}
                              type="button"
                              title={`Open PDF at page ${source.page_number}`}
                              onClick={() => setPdfViewer({ page: source.page_number, documentId: selectedDocumentId as number })}
                              style={{ color: "#c4ceff", background: "rgba(101, 133, 255, 0.12)", border: "1px solid rgba(101, 133, 255, 0.25)", borderRadius: "20px", padding: "6px 10px", fontSize: "11px", cursor: "pointer" }}
                            >
                              <FileText size={11} style={{ display: "inline", verticalAlign: "-2px", marginRight: "5px" }} />PDF page {source.page_number} <span style={{ marginLeft: 4 }}>↗</span>
                            </button>
                          ))}
                        </div>
                      </div>
                    );
                  })()}
                </div>
              ))}
              {chatLoading && <AgentThinking agent={assistantMode === "agent"} />}
            </div>

            {chatError && <p style={{ color: "#ff9aaa", fontSize: "13px", margin: "8px 0" }}>{chatError}</p>}
            <form onSubmit={handleAskQuestion} style={{ display: "flex", gap: "10px", marginTop: "12px" }}>
              <input
                value={chatQuestion}
                onChange={(event) => setChatQuestion(event.target.value)}
                placeholder={selectedDocumentId === "" ? "Select a financial report first" : assistantMode === "agent" ? "Ask the agent to analyze metrics, calculate ratios or search the report..." : "Ask about this financial report..."}
                disabled={selectedDocumentId === "" || chatLoading}
                style={{ flex: 1, minWidth: 0, padding: "13px 15px", borderRadius: "10px", background: "#171d2d", color: "#e4eaff", border: "1px solid #303a54", outline: "none" }}
              />
              <button className="primary-button" type="submit" disabled={selectedDocumentId === "" || !chatQuestion.trim() || chatLoading}>
                {chatLoading ? "Thinking..." : assistantMode === "agent" ? "Run agent" : "Ask AI"}
              </button>
            </form>
          </motion.section>

          <div id="risk-analysis" className="panel dashboard-card-target" style={{ marginTop: "22px", padding: "24px", scrollMarginTop: "24px" }}>
            <div className="panel-heading" style={{ marginBottom: "16px" }}>
              <div>
                <h3>Financial risk analysis</h3>
                <p>AI-identified disclosures and risk factors from the selected report</p>
              </div>
              <button
                className="primary-button"
                onClick={handleAnalyzeRisks}
                disabled={selectedDocumentId === "" || riskLoading}
              >
                <ShieldCheck size={17} />
                {riskLoading ? "Analyzing risks..." : "Analyze risks"}
              </button>
            </div>

            {riskError && (
              <div style={{ padding: "12px 14px", borderRadius: "9px", background: "rgba(255, 100, 120, 0.12)", color: "#ff9aaa", fontSize: "13px" }}>
                {riskError}
              </div>
            )}

            {riskLoading ? (
              <p style={{ color: "#aeb9d0", fontSize: "14px" }}>Reviewing the report and identifying disclosed risks...</p>
            ) : riskAnalysis ? (
              <>
                <div style={{ display: "flex", alignItems: "center", gap: "12px", flexWrap: "wrap", marginBottom: "14px" }}>
                  <span style={{ color: "#dce3f5", fontWeight: 700 }}>Overall risk level</span>
                  <span style={{ padding: "6px 11px", borderRadius: "20px", background: "rgba(166, 139, 250, 0.16)", color: "#c2adff", fontSize: "12px", fontWeight: 700, textTransform: "capitalize" }}>
                    {riskAnalysis.overall_risk_level || "Not specified"}
                  </span>
                  <span style={{ color: "#8793ad", fontSize: "12px" }}>{riskAnalysis.risks.length} risk factor(s) identified</span>
                </div>
                {riskAnalysis.executive_summary && (
                  <p style={{ color: "#b5c0d7", lineHeight: 1.7, fontSize: "14px", marginBottom: "18px" }}>
                    {riskAnalysis.executive_summary}
                  </p>
                )}
                <div style={{ display: "grid", gap: "12px" }}>
                  {riskAnalysis.risks.map((risk, index) => (
                    <div key={`${risk.title}-${index}`} style={{ padding: "16px", border: "1px solid #303a54", borderRadius: "12px", background: "rgba(23, 29, 45, 0.65)" }}>
                      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: "10px", flexWrap: "wrap", marginBottom: "8px" }}>
                        <strong style={{ color: "#e4eaff", fontSize: "14px" }}>{risk.title || risk.category || `Risk ${index + 1}`}</strong>
                        <span style={{ color: "#c2adff", background: "rgba(166, 139, 250, 0.13)", borderRadius: "16px", padding: "4px 9px", fontSize: "11px", textTransform: "capitalize" }}>{risk.severity || "Unrated"}</span>
                      </div>
                      <div style={{ color: "#8793ad", fontSize: "11px", marginBottom: "8px" }}>{risk.category || "General risk"}{risk.page_number != null ? ` · PDF page ${risk.page_number}` : ""}</div>
                      {risk.description && <p style={{ color: "#b5c0d7", fontSize: "13px", lineHeight: 1.6, margin: "0 0 8px" }}>{risk.description}</p>}
                      {risk.evidence && <p style={{ color: "#929fba", fontSize: "12px", lineHeight: 1.6, margin: "0 0 8px" }}><strong style={{ color: "#c5cee2" }}>Evidence: </strong>{risk.evidence}</p>}
                      {risk.recommended_review && <p style={{ color: "#aeb9d0", fontSize: "12px", lineHeight: 1.6, margin: 0 }}><strong style={{ color: "#c5cee2" }}>Recommended review: </strong>{risk.recommended_review}</p>}
                    </div>
                  ))}
                </div>
                {riskAnalysis.risks.length === 0 && <p style={{ color: "#9aa6c1", fontSize: "13px" }}>The analysis completed, but no individual risk entries were returned.</p>}
              </>
            ) : (
              <p style={{ color: "#9aa6c1", fontSize: "13px", margin: 0 }}>Select a financial report above and click “Analyze risks” to generate its risk assessment.</p>
            )}
          </div>

          <div id="financial-insights" className="panel dashboard-card-target" style={{ marginTop: "22px", padding: "24px", scrollMarginTop: "24px" }}>
            <div className="panel-heading" style={{ marginBottom: "14px" }}>
              <div>
                <h3><Sparkles size={18} style={{ display: "inline", verticalAlign: "middle", marginRight: "8px" }} />AI-generated financial insights</h3>
                <p>Executive summary, strengths, concerns and key financial ratios from the selected report</p>
              </div>
              <button
                className="primary-button"
                onClick={handleGenerateInsights}
                disabled={selectedDocumentId === "" || insightsLoading}
              >
                <Sparkles size={16} />
                {insightsLoading ? "Generating..." : financialInsights ? "Regenerate insights" : "Generate insights"}
              </button>
            </div>

            {insightsError && (
              <p style={{ color: "#ff9aaa", fontSize: "13px", margin: "8px 0" }}>{insightsError}</p>
            )}
            {insightsLoading ? (
              <p style={{ color: "#aeb9d0", fontSize: "14px" }}>FinSight AI is reviewing the financial statements and preparing insights...</p>
            ) : financialInsights ? (
              <div style={{ color: "#b5c0d7", fontSize: "14px", lineHeight: 1.75 }}>
                <MarkdownAnswer content={financialInsights} />
              </div>
            ) : (
              <p style={{ color: "#9aa6c1", fontSize: "13px", margin: 0 }}>Select a financial report and click “Generate insights” to create an AI-powered financial overview.</p>
            )}
          </div>

          <div className="bottom-grid">
            <div id="recent-documents" className="panel documents-panel" style={{ scrollMarginTop: "24px" }}>
              <div className="panel-heading">
                <div>
                  <h3>Recent documents</h3>
                  <p>Your recently uploaded financial reports</p>
                </div>

                <button
                  className="text-button"
                  onClick={fetchDocuments}
                >
                  Refresh <ArrowUpRight size={14} />
                </button>
              </div>

              <div className="document-list">
                {loading ? (
                  <p style={{ padding: "16px", color: "#9aa6c1" }}>
                    Loading documents...
                  </p>
                ) : error ? (
                  <p style={{ padding: "16px", color: "#ff9aaa" }}>
                    {error}
                  </p>
                ) : documents.length === 0 ? (
                  <p style={{ padding: "16px", color: "#9aa6c1" }}>
                    No documents uploaded yet. Upload your first financial
                    report to get started.
                  </p>
                ) : (
                  documents.slice(0, 5).map((doc) => (
                    <div
                      className="document-row document-row-clickable"
                      key={doc.id}
                      role="button"
                      tabIndex={0}
                      title={`Open ${doc.company_name || doc.filename}`}
                      aria-label={`Open PDF document ${doc.company_name || doc.filename}`}
                      onClick={() => {
                        setSelectedDocumentId(doc.id);
                        setPdfViewer({ page: 1, documentId: doc.id });
                      }}
                      onKeyDown={(event) => {
                        if (event.key === "Enter" || event.key === " ") {
                          event.preventDefault();
                          setSelectedDocumentId(doc.id);
                          setPdfViewer({ page: 1, documentId: doc.id });
                        }
                      }}
                    >
                      <div
                        className={`document-icon ${getDocumentColor(
                          doc.filename
                        )}`}
                      >
                        <FileText size={19} />
                      </div>

                      <div className="document-details">
                        <strong>
                          {doc.company_name || doc.filename}
                        </strong>

                        <span>
                          PDF Document · {doc.page_count} pages ·{" "}
                          {formatDate(doc.created_at)}
                        </span>
                      </div>

                      <span className="status">
                        <i />
                        {doc.status || "Uploaded"}
                      </span>

                      <button
                        className="more-button"
                        type="button"
                        title="Open PDF"
                        aria-label={`Open ${doc.company_name || doc.filename}`}
                        onClick={(event) => {
                          event.stopPropagation();
                          setSelectedDocumentId(doc.id);
                          setPdfViewer({ page: 1, documentId: doc.id });
                        }}
                      >
                        <MoreHorizontal size={19} />
                      </button>
                    </div>
                  ))
                )}
              </div>
            </div>

            <div className="panel upload-panel">
              <div className="upload-symbol">
                <Upload size={23} />
              </div>

              <h3>Bring your data in.</h3>

              <p>
                Upload a financial report to begin extracting insights and
                analyzing performance.
              </p>

              <button
                className="upload-button"
                onClick={handleUploadClick}
                disabled={uploading}
              >
                <Plus size={16} />
                {uploading ? "Processing PDF..." : "Upload a PDF"}
              </button>

              <span className="upload-caption">
                PDF files supported
              </span>
            </div>
          </div>

          <section id="company-comparison" className="panel" style={{ marginTop: "22px", padding: "24px", scrollMarginTop: "24px" }}>
            <div className="panel-heading" style={{ marginBottom: "18px" }}>
              <div>
                <h3><GitCompareArrows size={19} style={{ display: "inline", verticalAlign: "middle", marginRight: "8px" }} />Company Comparison</h3>
                <p>Compare verified financial metrics extracted from two uploaded reports.</p>
              </div>
              <span style={{ color: "#9aa6c1", fontSize: "12px" }}>Database-backed comparison</span>
            </div>

            <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(220px, 1fr))", gap: "12px", alignItems: "end" }}>
              <label style={{ display: "grid", gap: "7px", color: "#aeb9d0", fontSize: "12px" }}>
                FIRST REPORT
                <select value={comparisonLeftId} onChange={(event) => { setComparisonLeftId(event.target.value ? Number(event.target.value) : ""); setComparisonResult(null); setComparisonError(""); setComparisonInsights(""); setComparisonInsightsError(""); }} style={{ width: "100%", padding: "11px 12px", borderRadius: "9px", background: "#171d2d", color: "#e4eaff", border: "1px solid #39435e" }}>
                  <option value="">Select first report</option>
                  {documents.map((doc) => <option key={`left-${doc.id}`} value={doc.id}>{doc.company_name} · FY {doc.fiscal_year || "N/A"} · #{doc.id}</option>)}
                </select>
              </label>
              <label style={{ display: "grid", gap: "7px", color: "#aeb9d0", fontSize: "12px" }}>
                SECOND REPORT
                <select value={comparisonRightId} onChange={(event) => { setComparisonRightId(event.target.value ? Number(event.target.value) : ""); setComparisonResult(null); setComparisonError(""); setComparisonInsights(""); setComparisonInsightsError(""); }} style={{ width: "100%", padding: "11px 12px", borderRadius: "9px", background: "#171d2d", color: "#e4eaff", border: "1px solid #39435e" }}>
                  <option value="">Select second report</option>
                  {documents.map((doc) => <option key={`right-${doc.id}`} value={doc.id}>{doc.company_name} · FY {doc.fiscal_year || "N/A"} · #{doc.id}</option>)}
                </select>
              </label>
              <button type="button" onClick={handleCompareCompanies} disabled={comparisonLoading || comparisonLeftId === "" || comparisonRightId === ""} style={{ minHeight: "42px", padding: "10px 18px", border: 0, borderRadius: "9px", background: "linear-gradient(110deg, #6585ff, #8067e8)", color: "white", fontWeight: 700, cursor: comparisonLoading ? "wait" : "pointer", opacity: comparisonLoading || comparisonLeftId === "" || comparisonRightId === "" ? .65 : 1 }}>
                {comparisonLoading ? "Comparing reports..." : "Compare companies"}
              </button>
            </div>

            {comparisonError && <p role="alert" style={{ color: "#ff9aaa", fontSize: "13px", margin: "14px 0 0" }}>{comparisonError}</p>}

            {comparisonResult && (() => {
              const comparableRows = comparisonResult.comparisons.filter((item) => item.comparable);
              const chartUnit = comparableRows[0]?.left_unit || "";
              const chartCurrency = comparableRows[0]?.left_currency || "";
              const chartIsConsistent = comparableRows.length > 0 && comparableRows.every((item) => item.left_unit === chartUnit && item.right_unit === chartUnit && item.left_currency === chartCurrency && item.right_currency === chartCurrency);
              const chartData = chartIsConsistent ? comparableRows.map((item) => ({ metric: item.label, [comparisonResult.left.company_name]: item.left_value, [comparisonResult.right.company_name]: item.right_value })) : [];
              const formatAmount = (value: number, currency: string | null, unit: string | null) => `${currency || ""} ${Number(value).toLocaleString("en-US", { maximumFractionDigits: 2 })} ${unit || ""}`.trim();
              return (
                <div style={{ marginTop: "22px" }}>
                  <div style={{ display: "flex", justifyContent: "flex-end", marginBottom: "14px" }}>
                    <button
                      type="button"
                      onClick={handleDownloadComparisonPdf}
                      style={{ display: "inline-flex", alignItems: "center", gap: "8px", minHeight: "39px", padding: "9px 14px", border: "1px solid #53658f", borderRadius: "9px", background: "rgba(101,133,255,.12)", color: "#dce3f5", fontWeight: 700, cursor: "pointer" }}
                    >
                      <FileText size={15} />
                      Download comparison PDF
                    </button>
                  </div>
                  <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(180px, 1fr))", gap: "12px", marginBottom: "18px" }}>
                    <div style={{ background: "rgba(101,133,255,.09)", border: "1px solid #303a54", borderRadius: "11px", padding: "15px" }}>
                      <div style={{ color: "#9aa6c1", fontSize: "11px", marginBottom: "7px" }}>FIRST COMPANY · NET PROFIT MARGIN</div>
                      <div style={{ color: "#e4eaff", fontSize: "23px", fontWeight: 700 }}>{comparisonResult.ratios.left_net_profit_margin == null ? "—" : `${comparisonResult.ratios.left_net_profit_margin.toFixed(2)}%`}</div>
                      <div style={{ color: "#8793ad", fontSize: "11px", marginTop: "5px" }}>{comparisonResult.left.company_name} · FY {comparisonResult.left.fiscal_year ?? "N/A"}</div>
                    </div>
                    <div style={{ background: "rgba(166,139,250,.08)", border: "1px solid #303a54", borderRadius: "11px", padding: "15px" }}>
                      <div style={{ color: "#9aa6c1", fontSize: "11px", marginBottom: "7px" }}>SECOND COMPANY · NET PROFIT MARGIN</div>
                      <div style={{ color: "#e4eaff", fontSize: "23px", fontWeight: 700 }}>{comparisonResult.ratios.right_net_profit_margin == null ? "—" : `${comparisonResult.ratios.right_net_profit_margin.toFixed(2)}%`}</div>
                      <div style={{ color: "#8793ad", fontSize: "11px", marginTop: "5px" }}>{comparisonResult.right.company_name} · FY {comparisonResult.right.fiscal_year ?? "N/A"}</div>
                    </div>
                    <div style={{ background: "rgba(101,133,255,.06)", border: "1px solid #303a54", borderRadius: "11px", padding: "15px" }}>
                      <div style={{ color: "#9aa6c1", fontSize: "11px", marginBottom: "7px" }}>COMPARABLE METRICS</div>
                      <div style={{ color: "#e4eaff", fontSize: "23px", fontWeight: 700 }}>{comparableRows.length}</div>
                      <div style={{ color: "#8793ad", fontSize: "11px", marginTop: "5px" }}>of {comparisonResult.comparisons.length} shared metrics</div>
                    </div>
                  </div>

                  {comparisonResult.comparisons.length > 0 ? (
                    <div style={{ overflowX: "auto", border: "1px solid #303a54", borderRadius: "11px" }}>
                      <table style={{ width: "100%", borderCollapse: "collapse", minWidth: "680px", fontSize: "12px" }}>
                        <thead><tr style={{ background: "rgba(101,133,255,.09)", color: "#cbd5ed", textAlign: "left" }}>
                          {["Metric", comparisonResult.left.company_name, comparisonResult.right.company_name, "Difference", "% difference", "Status"].map((heading) => <th key={heading} style={{ padding: "12px", borderBottom: "1px solid #303a54", whiteSpace: "nowrap" }}>{heading}</th>)}
                        </tr></thead>
                        <tbody>{comparisonResult.comparisons.map((item) => <tr key={item.key} style={{ color: "#c5cee2", borderBottom: "1px solid rgba(48,58,84,.65)" }}>
                          <td style={{ padding: "12px", fontWeight: 600, color: "#e4eaff" }}>{item.label}<div style={{ color: "#78849e", fontSize: "10px", marginTop: "4px" }}>PDF pages {item.left_page ?? "—"} / {item.right_page ?? "—"}</div></td>
                          <td style={{ padding: "12px", whiteSpace: "nowrap" }}>{formatAmount(item.left_value, item.left_currency, item.left_unit)}</td>
                          <td style={{ padding: "12px", whiteSpace: "nowrap" }}>{formatAmount(item.right_value, item.right_currency, item.right_unit)}</td>
                          <td style={{ padding: "12px", whiteSpace: "nowrap" }}>{item.comparable && item.difference != null ? formatAmount(item.difference, item.left_currency, item.left_unit) : "—"}</td>
                          <td style={{ padding: "12px", whiteSpace: "nowrap" }}>{item.comparable && item.percentage_difference != null ? `${item.percentage_difference.toFixed(2)}%` : "—"}</td>
                          <td style={{ padding: "12px" }}><span style={{ color: item.comparable ? "#8bd9b5" : "#f3c779", background: item.comparable ? "rgba(75,190,135,.1)" : "rgba(243,199,121,.1)", padding: "5px 8px", borderRadius: "20px", whiteSpace: "nowrap" }}>{item.comparable ? "Comparable" : "Check units"}</span></td>
                        </tr>)}</tbody>
                      </table>
                    </div>
                  ) : (
                    <p style={{ color: "#aeb9d0", fontSize: "13px" }}>No overlapping extracted metrics were found. Extract metrics from both reports and try again.</p>
                  )}

                  {chartIsConsistent && (
                    <div style={{ marginTop: "20px" }}>
                      <h4 style={{ color: "#dce3f5", fontSize: "13px", margin: "0 0 10px" }}>Comparable financial metrics · {chartCurrency} {chartUnit}</h4>
                      <div style={{ height: "280px", width: "100%" }}>
                        <ResponsiveContainer width="100%" height="100%">
                          <BarChart data={chartData} barGap={5}>
                            <CartesianGrid stroke="#252c40" strokeDasharray="4 5" vertical={false} />
                            <XAxis dataKey="metric" stroke="#8793ad" tickLine={false} axisLine={false} />
                            <YAxis stroke="#8793ad" tickLine={false} axisLine={false} />
                            <Tooltip cursor={false} contentStyle={{ background: "#171d2d", border: "1px solid #303a54", borderRadius: "10px", color: "#fff" }} />
                            <Bar dataKey={comparisonResult.left.company_name} fill="#6585ff" radius={[6, 6, 0, 0]} />
                            <Bar dataKey={comparisonResult.right.company_name} fill="#a78bfa" radius={[6, 6, 0, 0]} />
                          </BarChart>
                        </ResponsiveContainer>
                      </div>
                    </div>
                  )}

                  {comparisonResult.warnings.length > 0 && <div style={{ marginTop: "16px", padding: "12px 14px", borderRadius: "9px", background: "rgba(243,199,121,.08)", border: "1px solid rgba(243,199,121,.22)" }}><strong style={{ color: "#f3c779", fontSize: "11px" }}>COMPARISON NOTES</strong>{comparisonResult.warnings.map((warning, index) => <p key={index} style={{ color: "#c5cee2", fontSize: "12px", lineHeight: 1.6, margin: "6px 0 0" }}>{warning}</p>)}</div>}
                  <p style={{ color: "#78849e", fontSize: "10px", margin: "12px 0 0" }}>{comparisonResult.message}</p>
                </div>
              );
            })()}

            {comparisonResult && (
              <div style={{ marginTop: "22px", borderTop: "1px solid #303a54", paddingTop: "20px" }}>
                <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: "12px", flexWrap: "wrap" }}>
                  <div>
                    <h4 style={{ color: "#e4eaff", fontSize: "15px", margin: "0 0 5px" }}>
                      <Sparkles size={17} style={{ display: "inline", verticalAlign: "-3px", marginRight: "7px", color: "#a78bfa" }} />
                      AI Comparison Insights
                    </h4>
                    <p style={{ color: "#9aa6c1", fontSize: "12px", margin: 0 }}>
                      Gemini-generated analysis grounded in the comparable metrics above.
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={handleGenerateComparisonInsights}
                    disabled={comparisonInsightsLoading || comparisonLoading || !comparisonResult.comparisons.some((item) => item.comparable)}
                    style={{ minHeight: "40px", padding: "10px 16px", border: 0, borderRadius: "9px", background: "linear-gradient(110deg, #8067e8, #6585ff)", color: "white", fontWeight: 700, cursor: comparisonInsightsLoading ? "wait" : "pointer", opacity: comparisonInsightsLoading || !comparisonResult.comparisons.some((item) => item.comparable) ? .6 : 1 }}
                  >
                    <Sparkles size={15} style={{ display: "inline", verticalAlign: "-3px", marginRight: "7px" }} />
                    {comparisonInsightsLoading ? "Generating AI report..." : comparisonInsights ? "Regenerate AI insights" : "Generate AI comparison insights"}
                  </button>
                </div>

                {comparisonInsightsError && (
                  <div role="alert" style={{ marginTop: "14px", padding: "12px 14px", borderRadius: "9px", background: "rgba(255,100,120,.1)", border: "1px solid rgba(255,100,120,.22)", color: "#ff9aaa", fontSize: "13px", lineHeight: 1.6 }}>
                    {comparisonInsightsError}
                  </div>
                )}

                {comparisonInsightsLoading && (
                  <p style={{ color: "#aeb9d0", fontSize: "13px", marginTop: "16px" }}>
                    FinSight AI is analyzing the two companies. This may take a little while...
                  </p>
                )}

                {comparisonInsights && !comparisonInsightsLoading && (
                  <div style={{ marginTop: "16px", padding: "18px", border: "1px solid #39435e", borderRadius: "12px", background: "rgba(23,29,45,.65)", color: "#c5cee2", fontSize: "13px", lineHeight: 1.8 }}>
                    <MarkdownAnswer content={comparisonInsights} />
                  </div>
                )}

                {!comparisonInsights && !comparisonInsightsLoading && !comparisonInsightsError && (
                  <p style={{ color: "#8793ad", fontSize: "12px", margin: "14px 0 0" }}>
                    Run the comparison first, then generate an AI-written report covering profitability, balance-sheet position, cash flow, relative strengths and limitations.
                  </p>
                )}
              </div>
            )}
          </section>

          <footer className="footer">
            <span>© 2026 FinSight AI</span>
            <span>Financial intelligence, reimagined.</span>
          </footer>
        </section>
      </main>

      {pdfViewer && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label={`PDF viewer, page ${pdfViewer.page}`}
          onClick={(event) => {
            if (event.target === event.currentTarget) setPdfViewer(null);
          }}
          style={{ position: "fixed", inset: 0, zIndex: 1000, background: "rgba(5, 8, 18, 0.86)", display: "flex", alignItems: "center", justifyContent: "center", padding: "22px" }}
        >
          <div style={{ width: "min(1100px, 100%)", height: "min(92vh, 900px)", background: "#111827", border: "1px solid #35415c", borderRadius: "14px", overflow: "hidden", display: "flex", flexDirection: "column", boxShadow: "0 24px 80px rgba(0,0,0,.5)" }}>
            <div style={{ minHeight: "56px", padding: "0 18px", display: "flex", alignItems: "center", justifyContent: "space-between", gap: "12px", borderBottom: "1px solid #303a54", color: "#e4eaff" }}>
              <div style={{ fontWeight: 600, fontSize: "14px" }}> <FileText size={16} style={{ display: "inline", verticalAlign: "-3px", marginRight: "8px" }} /> Financial report · Page {pdfViewer.page}</div>
              <button type="button" onClick={() => setPdfViewer(null)} aria-label="Close PDF viewer" style={{ display: "inline-flex", alignItems: "center", gap: "7px", color: "#dce3f5", background: "#222c42", border: "1px solid #3a4662", borderRadius: "8px", padding: "8px 11px", cursor: "pointer" }}><X size={16} /> Close</button>
            </div>
            <iframe
              title={`Financial report page ${pdfViewer.page}`}
              src={`${API_BASE_URL}/api/documents/${pdfViewer.documentId}/pdf#page=${pdfViewer.page}&view=FitH`}
              style={{ width: "100%", flex: 1, border: 0, background: "#fff" }}
            />
          </div>
        </div>
      )}
    </div>
  );
}

export default App;
