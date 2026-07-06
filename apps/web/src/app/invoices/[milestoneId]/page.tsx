"use client";

import { useParams } from "next/navigation";
import { useQuery } from "convex/react";
import { api } from "@studio-books/backend/convex/_generated/api";
import type { Id } from "@studio-books/backend/convex/_generated/dataModel";
import Link from "next/link";
import { FileText, Printer, ArrowLeft } from "lucide-react";

function fmtDate(ts: number): string {
  return new Date(ts).toLocaleDateString("en-US", {
    day: "numeric",
    month: "long",
    year: "numeric",
  });
}

function fmtPKR(n: number): string {
  return `Rs ${Math.round(n).toLocaleString("en-PK")}`;
}

export default function InvoicePage() {
  const params = useParams();
  const milestoneId = (
    Array.isArray(params.milestoneId) ? params.milestoneId[0] : params.milestoneId
  ) as string;

  const data = useQuery(api.milestones.getMilestone, {
    id: milestoneId as Id<"milestones">,
  });
  const settings = useQuery(api.settings.getSettings);

  // ── Loading ─────────────────────────────────────────────────────────────
  if (data === undefined || settings === undefined) {
    return (
      <div className="p-8 max-w-2xl mx-auto space-y-4 animate-pulse">
        <div className="h-8 bg-muted rounded w-48" />
        <div className="h-64 bg-muted rounded" />
      </div>
    );
  }

  if (data === null) {
    return (
      <div className="p-8 max-w-2xl mx-auto text-center py-16">
        <p className="text-muted-foreground mb-4">Milestone not found.</p>
        <Link href="/projects" className="text-primary underline text-sm">
          Back to Projects
        </Link>
      </div>
    );
  }

  const milestone = data;
  const project = data.project;

  const isUSD = milestone.currency === "USD";
  const pkrAmount = isUSD && milestone.exchangeRatePKR
    ? Math.round(milestone.amount * milestone.exchangeRatePKR)
    : milestone.amount;

  const invoiceDate = milestone.invoicedAt ?? milestone.paidAt ?? Date.now();
  const invoiceNum = `INV-${milestoneId.slice(-6).toUpperCase()}`;

  const studioName =
    settings.founderAName && settings.founderBName
      ? `${settings.founderAName} & ${settings.founderBName}`
      : "Studio Books";

  // ── PDF Download ─────────────────────────────────────────────────────────
  async function handleDownloadPDF() {
    const { jsPDF } = await import("jspdf");
    const doc = new jsPDF({ unit: "mm", format: "a4" });

    const pageW = doc.internal.pageSize.getWidth();
    const margin = 20;

    // Header
    doc.setFontSize(28);
    doc.setFont("helvetica", "bold");
    doc.text("INVOICE", pageW / 2, 30, { align: "center" });

    doc.setFontSize(11);
    doc.setFont("helvetica", "normal");
    doc.text(studioName, pageW / 2, 40, { align: "center" });

    // Divider
    doc.setLineWidth(0.5);
    doc.line(margin, 46, pageW - margin, 46);

    // Invoice meta
    doc.setFontSize(10);
    doc.setFont("helvetica", "bold");
    doc.text("Invoice Number:", margin, 56);
    doc.setFont("helvetica", "normal");
    doc.text(invoiceNum, margin + 38, 56);

    doc.setFont("helvetica", "bold");
    doc.text("Date:", margin, 63);
    doc.setFont("helvetica", "normal");
    doc.text(fmtDate(invoiceDate), margin + 38, 63);

    // Bill To
    doc.setFont("helvetica", "bold");
    doc.text("Bill To:", margin, 76);
    doc.setFont("helvetica", "normal");
    doc.text(project?.clientName ?? "Client", margin, 83);
    if (project?.name) {
      doc.setFontSize(9);
      doc.setTextColor(120, 120, 120);
      doc.text(project.name, margin, 89);
      doc.setTextColor(0, 0, 0);
      doc.setFontSize(10);
    }

    // Line items header
    doc.setLineWidth(0.3);
    doc.line(margin, 100, pageW - margin, 100);

    doc.setFont("helvetica", "bold");
    doc.text("Description", margin, 107);
    doc.text("Amount", pageW - margin, 107, { align: "right" });

    doc.setLineWidth(0.2);
    doc.line(margin, 110, pageW - margin, 110);

    // Line item
    doc.setFont("helvetica", "normal");
    doc.text(milestone.title, margin, 118);

    if (isUSD && milestone.exchangeRatePKR) {
      doc.text(
        `USD ${milestone.amount.toLocaleString("en-US")}`,
        pageW - margin,
        118,
        { align: "right" }
      );
      doc.setFontSize(8);
      doc.setTextColor(120, 120, 120);
      doc.text(
        `@ Rs ${milestone.exchangeRatePKR.toLocaleString("en-PK")} / USD`,
        pageW - margin,
        124,
        { align: "right" }
      );
      doc.setTextColor(0, 0, 0);
      doc.setFontSize(10);
    } else {
      doc.text(fmtPKR(milestone.amount), pageW - margin, 118, { align: "right" });
    }

    // Total
    const totalY = isUSD ? 138 : 130;
    doc.setLineWidth(0.5);
    doc.line(margin, totalY - 4, pageW - margin, totalY - 4);

    doc.setFont("helvetica", "bold");
    doc.setFontSize(11);
    doc.text("Total (PKR)", margin, totalY + 4);
    doc.text(fmtPKR(pkrAmount), pageW - margin, totalY + 4, { align: "right" });

    // Footer
    doc.setFont("helvetica", "italic");
    doc.setFontSize(9);
    doc.setTextColor(120, 120, 120);
    doc.text("Thank you for your business.", pageW / 2, 270, { align: "center" });

    doc.save(`${invoiceNum}.pdf`);
  }

  return (
    <>
      {/* Print-hide style */}
      <style>{`@media print { .no-print { display: none !important; } }`}</style>

      <div className="p-4 max-w-2xl mx-auto space-y-4">
        {/* Toolbar — hidden on print */}
        <div className="no-print flex items-center justify-between">
          <Link
            href={project?._id ? `/projects/${project._id}` : "/projects"}
            className="inline-flex items-center gap-1 text-sm text-muted-foreground hover:text-foreground"
          >
            <ArrowLeft className="w-4 h-4" />
            Back to Project
          </Link>
          <div className="flex gap-2">
            <button
              onClick={() => window.print()}
              className="inline-flex items-center gap-1.5 px-3 py-2 border border-border rounded-lg text-sm text-foreground hover:bg-muted transition-colors min-h-[40px]"
            >
              <Printer className="w-4 h-4" />
              Print
            </button>
            <button
              onClick={handleDownloadPDF}
              className="inline-flex items-center gap-1.5 px-3 py-2 bg-primary text-primary-foreground rounded-lg text-sm font-medium hover:bg-primary/80 transition-colors min-h-[40px]"
            >
              <FileText className="w-4 h-4" />
              Download PDF
            </button>
          </div>
        </div>

        {/* Invoice Card */}
        <div className="border border-border rounded-xl bg-white dark:bg-card p-8 shadow-sm space-y-6">
          {/* Header */}
          <div className="text-center space-y-1">
            <h1 className="text-3xl font-bold tracking-tight text-foreground">INVOICE</h1>
            <p className="text-sm text-muted-foreground">{studioName}</p>
          </div>

          <hr className="border-border" />

          {/* Invoice meta */}
          <div className="grid grid-cols-2 gap-4 text-sm">
            <div className="space-y-1">
              <p className="text-muted-foreground text-xs uppercase tracking-wide font-semibold">
                Invoice Number
              </p>
              <p className="font-mono font-semibold text-foreground">{invoiceNum}</p>
            </div>
            <div className="space-y-1 text-right">
              <p className="text-muted-foreground text-xs uppercase tracking-wide font-semibold">
                Date
              </p>
              <p className="text-foreground">{fmtDate(invoiceDate)}</p>
            </div>
          </div>

          {/* Bill To */}
          <div className="space-y-1">
            <p className="text-muted-foreground text-xs uppercase tracking-wide font-semibold">
              Bill To
            </p>
            <p className="text-foreground font-semibold">
              {project?.clientName ?? "Client"}
            </p>
            {project?.name && (
              <p className="text-sm text-muted-foreground">{project.name}</p>
            )}
          </div>

          {/* Line items */}
          <div>
            <div className="grid grid-cols-[1fr_auto] gap-4 border-b border-border pb-2 mb-2">
              <span className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">
                Description
              </span>
              <span className="text-xs font-semibold uppercase tracking-wide text-muted-foreground text-right">
                Amount
              </span>
            </div>

            <div className="grid grid-cols-[1fr_auto] gap-4 py-3 border-b border-border">
              <span className="text-sm text-foreground">{milestone.title}</span>
              <div className="text-right">
                {isUSD ? (
                  <div className="space-y-0.5">
                    <p className="text-sm font-medium text-foreground">
                      USD {milestone.amount.toLocaleString("en-US")}
                    </p>
                    {milestone.exchangeRatePKR && (
                      <p className="text-xs text-muted-foreground">
                        @ Rs {milestone.exchangeRatePKR.toLocaleString("en-PK")} / USD
                      </p>
                    )}
                  </div>
                ) : (
                  <span className="text-sm font-medium text-foreground">
                    {fmtPKR(milestone.amount)}
                  </span>
                )}
              </div>
            </div>

            {/* Total */}
            <div className="grid grid-cols-[1fr_auto] gap-4 pt-3">
              <span className="text-sm font-bold text-foreground">Total (PKR)</span>
              <span className="text-sm font-bold text-foreground">{fmtPKR(pkrAmount)}</span>
            </div>
          </div>

          <hr className="border-border" />

          {/* Footer */}
          <p className="text-center text-sm text-muted-foreground italic">
            Thank you for your business.
          </p>
        </div>
      </div>
    </>
  );
}
