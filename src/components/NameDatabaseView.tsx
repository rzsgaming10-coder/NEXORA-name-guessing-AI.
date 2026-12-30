import { ChangeEvent, DragEvent, FormEvent, useMemo, useRef, useState } from "react";
import { ArrowLeft, FileSpreadsheet, Loader2, LogIn, Plus, Search, Sparkles, Upload, X } from "lucide-react";
import { BUILT_IN_BD_NAMES, NameEntry, inferNameTraits } from "../data/bdNamesIndex";
import { ParsedCsvName, parseNamesFromCsv } from "../lib/csvParser";
import { UIStrings } from "../lib/i18n";

interface NameDatabaseViewProps {
  copy: UIStrings;
  names: NameEntry[];
  isSignedIn: boolean;
  onSignIn: () => void;
  onBack: () => void;
  onAddName: (entry: NameEntry) => Promise<boolean>;
  onBulkAddNames: (entries: NameEntry[]) => Promise<number>;
  onUpdateCustomNames: (entries: NameEntry[]) => Promise<number>;
}

const BUILT_IN_LOOKUP = new Map<
  string,
  { gender: "m" | "f" | "u"; origin: NameEntry["origin"] }
>();
for (const entry of BUILT_IN_BD_NAMES) {
  const k = entry.name.trim().toLowerCase().replace(/[^a-z]/g, "");
  if (k && !BUILT_IN_LOOKUP.has(k)) {
    BUILT_IN_LOOKUP.set(k, { gender: entry.gender, origin: entry.origin });
  }
}

function waitMs(ms: number): Promise<void> {
  return new Promise((resolve) => window.setTimeout(resolve, ms));
}

async function classifyNamesWithAI(
  rawNames: string[]
): Promise<Array<{ name: string; gender: "m" | "f" | "u"; origin: NameEntry["origin"] }>> {
  const results: Array<{
    name: string;
    gender: "m" | "f" | "u";
    origin: NameEntry["origin"];
  }> = [];
  const unknownNames: string[] = [];

  // Reuse verified gender & origin already present in our built-in 2,115+ database
  // so we never waste Gemini API quota re-classifying known names!
  for (const nm of rawNames) {
    const k = nm.trim().toLowerCase().replace(/[^a-z]/g, "");
    const known = BUILT_IN_LOOKUP.get(k);
    if (known) {
      results.push({ name: nm, gender: known.gender, origin: known.origin });
    } else {
      unknownNames.push(nm);
    }
  }

  const CHUNK_SIZE = 180;
  for (let i = 0; i < unknownNames.length; i += CHUNK_SIZE) {
    if (i > 0) await waitMs(1000); // Stay safely under Free Tier RPM limits
    const chunk = unknownNames.slice(i, i + CHUNK_SIZE);
    const res = await fetch("/api/nexora/classify", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ names: chunk }),
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) {
      throw new Error(data?.error || "AI auto-detection failed.");
    }
    if (Array.isArray(data?.items)) {
      results.push(...data.items);
    }
  }

  return results;
}

export function NameDatabaseView({
  copy,
  names,
  isSignedIn,
  onSignIn,
  onBack,
  onAddName,
  onBulkAddNames,
  onUpdateCustomNames,
}: NameDatabaseViewProps) {
  const [query, setQuery] = useState("");
  const [genderFilter, setGenderFilter] = useState<"all" | "m" | "f" | "u">("all");
  const [newName, setNewName] = useState("");
  const [newGender, setNewGender] = useState<"m" | "f" | "u">("m");
  const [newOrigin, setNewOrigin] = useState<NameEntry["origin"]>("muslim");
  const [isSavingSingle, setIsSavingSingle] = useState(false);
  const [singleNotice, setSingleNotice] = useState<string | null>(null);
  const [singleError, setSingleError] = useState<string | null>(null);
  const [showBulk, setShowBulk] = useState(false);
  const [bulkText, setBulkText] = useState("");
  const [autoDetect, setAutoDetect] = useState(true);
  const [bulkGender, setBulkGender] = useState<"m" | "f" | "u">("u");
  const [bulkOrigin, setBulkOrigin] = useState<NameEntry["origin"]>("bangla");
  const [isClassifying, setIsClassifying] = useState(false);
  const [bulkProgress, setBulkProgress] = useState<string | null>(null);
  const [bulkNotice, setBulkNotice] = useState<string | null>(null);
  const [bulkError, setBulkError] = useState<string | null>(null);
  const [csvFileName, setCsvFileName] = useState<string | null>(null);
  const [csvPreview, setCsvPreview] = useState<{
    items: ParsedCsvName[];
    detectedColumns: string[];
  } | null>(null);
  const [isDraggingCsv, setIsDraggingCsv] = useState(false);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const unlabeledCustomNames = useMemo(
    () => names.filter((n) => n.custom && n.gender === "u"),
    [names]
  );

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    const matches = names.filter((n) => {
      if (genderFilter !== "all" && n.gender !== genderFilter) return false;
      if (!q) return true;
      return (
        n.name.toLowerCase().includes(q) || n.bangla.toLowerCase().includes(q)
      );
    });
    if (!q) return matches;
    return matches.sort((a, b) => {
      const an = a.name.toLowerCase();
      const bn = b.name.toLowerCase();
      const ab = a.bangla.toLowerCase();
      const bb = b.bangla.toLowerCase();
      const score = (eng: string, bang: string) => {
        if (eng === q || bang === q) return 0;
        if (eng.startsWith(q) || bang.startsWith(q)) return 1;
        return 2;
      };
      const diff = score(an, ab) - score(bn, bb);
      if (diff !== 0) return diff;
      return an.localeCompare(bn);
    });
  }, [names, query, genderFilter]);

  const handleAdd = async (e: FormEvent) => {
    e.preventDefault();
    setSingleNotice(null);
    setSingleError(null);
    const trimmed = newName.trim();
    if (!trimmed) return;
    if (!isSignedIn) {
      setSingleError("Sign in with Google to add names to the global database.");
      return;
    }
    setIsSavingSingle(true);
    try {
      const added = await onAddName(inferNameTraits(trimmed, newGender, newOrigin));
      setSingleNotice(
        added
          ? `Added "${trimmed}" to the global database.`
          : `"${trimmed}" is already in the global database.`
      );
      if (added) setNewName("");
    } catch (err) {
      setSingleError(
        err instanceof Error ? err.message : "Could not save name right now."
      );
    } finally {
      setIsSavingSingle(false);
    }
  };

  const saveEntriesInChunks = async (entries: NameEntry[]): Promise<number> => {
    const CHUNK = 500;
    let totalAdded = 0;
    const batches = Math.ceil(entries.length / CHUNK);
    for (let i = 0; i < entries.length; i += CHUNK) {
      const batchNo = Math.floor(i / CHUNK) + 1;
      if (batches > 1) {
        setBulkProgress(`Saving batch ${batchNo} of ${batches}...`);
      }
      const added = await onBulkAddNames(entries.slice(i, i + CHUNK));
      totalAdded += added;
    }
    return totalAdded;
  };

  const clearCsvSelection = () => {
    setCsvFileName(null);
    setCsvPreview(null);
    if (fileInputRef.current) {
      fileInputRef.current.value = "";
    }
  };

  const loadCsvFile = async (file: File) => {
    setBulkNotice(null);
    setBulkError(null);
    setShowBulk(true);

    const lowerName = file.name.toLowerCase();
    if (!lowerName.endsWith(".csv") && !lowerName.endsWith(".txt") && file.type && !file.type.includes("csv") && !file.type.includes("text")) {
      setBulkError("Please select a valid .csv or .txt file.");
      return;
    }

    if (file.size > 5 * 1024 * 1024) {
      setBulkError("CSV file is too large (maximum 5 MB).");
      return;
    }

    try {
      const text = await file.text();
      const parsed = parseNamesFromCsv(text);
      if (parsed.items.length === 0) {
        clearCsvSelection();
        setBulkError("No valid names found in that CSV file.");
        return;
      }
      setCsvFileName(file.name);
      setCsvPreview({
        items: parsed.items,
        detectedColumns: parsed.detectedColumns,
      });
    } catch {
      clearCsvSelection();
      setBulkError("Could not read the selected CSV file.");
    }
  };

  const handleCsvInputChange = async (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    await loadCsvFile(file);
  };

  const handleCsvDrop = async (e: DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    setIsDraggingCsv(false);
    const file = e.dataTransfer.files?.[0];
    if (!file) return;
    await loadCsvFile(file);
  };

  const handleBulkImport = async (e: FormEvent) => {
    e.preventDefault();
    setBulkNotice(null);
    setBulkError(null);
    setBulkProgress(null);

    if (!isSignedIn) {
      setBulkError("Sign in with Google to import names to the global database.");
      return;
    }

    // Prefer uploaded CSV preview if present; otherwise parse pasted text
    let sourceItems: ParsedCsvName[] = [];
    if (csvPreview && csvPreview.items.length > 0) {
      sourceItems = csvPreview.items;
    } else {
      const tokens = bulkText
        .split(/[\n,;|\t]+/)
        .map((part) => part.replace(/[^a-zA-Z\s'-]/g, " ").trim())
        .map((part) => part.split(/\s+/)[0] || "")
        .filter((tok) => tok.length >= 2 && tok.length <= 24);

      sourceItems = Array.from(
        new Map(
          tokens.map((t) => [
            t.toLowerCase(),
            { name: t.charAt(0).toUpperCase() + t.slice(1).toLowerCase() },
          ])
        ).values()
      );
    }

    if (sourceItems.length === 0) {
      setBulkError("Upload a CSV file or paste valid names first.");
      return;
    }

    setIsClassifying(true);
    try {
      const readyEntries: NameEntry[] = [];
      const needAiNames: string[] = [];
      const banglaMap = new Map<string, string>();

      for (const item of sourceItems) {
        if (item.bangla) {
          banglaMap.set(item.name.toLowerCase(), item.bangla);
        }
        if (item.gender && item.origin) {
          const entry = inferNameTraits(item.name, item.gender, item.origin);
          if (item.bangla) entry.bangla = item.bangla;
          readyEntries.push(entry);
        } else if (!autoDetect) {
          const entry = inferNameTraits(
            item.name,
            item.gender ?? bulkGender,
            item.origin ?? bulkOrigin
          );
          if (item.bangla) entry.bangla = item.bangla;
          readyEntries.push(entry);
        } else {
          needAiNames.push(item.name);
        }
      }

      if (needAiNames.length > 0) {
        setBulkProgress(`Auto-detecting ${needAiNames.length} name${needAiNames.length === 1 ? "" : "s"}...`);
        const classified = await classifyNamesWithAI(needAiNames);
        for (const item of classified) {
          const entry = inferNameTraits(item.name, item.gender, item.origin);
          const bn = banglaMap.get(item.name.toLowerCase());
          if (bn) entry.bangla = bn;
          readyEntries.push(entry);
        }
      }

      const added = await saveEntriesInChunks(readyEntries);
      const fromCsvLabel = csvFileName ? ` from ${csvFileName}` : "";
      setBulkNotice(
        added > 0
          ? `Added ${added} new name${added === 1 ? "" : "s"}${fromCsvLabel} globally!`
          : `All names${fromCsvLabel} are already saved in the global database.`
      );
      if (csvPreview) {
        clearCsvSelection();
      } else if (added > 0) {
        setBulkText("");
      }
    } catch (err) {
      setBulkError(
        err instanceof Error ? err.message : "Could not import names right now."
      );
    } finally {
      setIsClassifying(false);
      setBulkProgress(null);
    }
  };

  const handleClassifyExistingUnlabeled = async () => {
    if (unlabeledCustomNames.length === 0 || isClassifying) return;
    if (!isSignedIn) {
      setShowBulk(true);
      setBulkError("Sign in with Google to update names in the global database.");
      return;
    }
    setBulkNotice(null);
    setBulkError(null);
    setShowBulk(true);
    setIsClassifying(true);
    try {
      const targetNames = unlabeledCustomNames.map((n) => n.name).slice(0, 360);
      const classified = await classifyNamesWithAI(targetNames);
      const updates = classified.map((item) =>
        inferNameTraits(item.name, item.gender, item.origin)
      );
      const changed = await onUpdateCustomNames(updates);
      setBulkNotice(
        `AI auto-detected gender & origin for ${changed} saved imported name${changed === 1 ? "" : "s"} globally!`
      );
    } catch (err) {
      setBulkError(
        err instanceof Error
          ? err.message
          : "Could not auto-detect saved names right now."
      );
    } finally {
      setIsClassifying(false);
    }
  };

  return (
    <main className="mx-auto max-w-5xl px-4 py-10 sm:px-6 lg:px-8">
      <div className="flex flex-wrap items-center justify-between gap-4 border-b border-slate-200 pb-6">
        <div className="flex items-center gap-3">
          <button
            type="button"
            onClick={onBack}
            className="inline-flex min-h-[40px] items-center justify-center rounded-lg border border-slate-200 bg-white px-3 text-slate-600 cursor-pointer transition-colors hover:border-slate-300 hover:text-slate-950 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-500"
            aria-label={copy.navHome}
          >
            <ArrowLeft className="h-4 w-4" />
          </button>
          <div>
            <h1 className="text-2xl font-bold tracking-tight text-slate-900">
              {copy.databaseTitle}
            </h1>
            <p className="mt-0.5 text-sm text-slate-500">
              {names.length.toLocaleString()} {copy.namesCountLabel} ·{" "}
              {copy.databaseSubtitle}
            </p>
          </div>
        </div>

        {unlabeledCustomNames.length > 0 && (
          <button
            type="button"
            onClick={handleClassifyExistingUnlabeled}
            disabled={isClassifying}
            className="inline-flex min-h-[42px] items-center gap-2 rounded-xl border border-amber-300 bg-amber-50 px-4 text-xs font-semibold text-amber-950 cursor-pointer transition-colors hover:bg-amber-100 disabled:opacity-50"
          >
            {isClassifying ? (
              <Loader2 className="h-3.5 w-3.5 animate-spin" />
            ) : (
              <Sparkles className="h-3.5 w-3.5 text-amber-600" />
            )}
            <span>
              Auto-Detect {unlabeledCustomNames.length} Imported Name
              {unlabeledCustomNames.length === 1 ? "" : "s"}
            </span>
          </button>
        )}
      </div>

      {/* Add new custom name */}
      <form
        onSubmit={handleAdd}
        className="mt-6 rounded-2xl border border-slate-200 bg-white p-5"
      >
        <p className="text-sm font-semibold text-slate-900">
          {copy.addNameTitle}
        </p>
        <div className="mt-3 flex flex-wrap items-center gap-3">
          <input
            type="text"
            value={newName}
            onChange={(e) => setNewName(e.target.value)}
            placeholder={copy.addNamePlaceholder}
            maxLength={50}
            className="min-h-[44px] min-w-[200px] flex-1 rounded-xl border border-slate-300 bg-white px-4 text-sm text-slate-900 placeholder:text-slate-400 focus:border-amber-500 focus:outline-none focus:ring-2 focus:ring-amber-200"
          />
          <select
            value={newGender}
            onChange={(e) => setNewGender(e.target.value as "m" | "f" | "u")}
            className="min-h-[44px] rounded-xl border border-slate-300 bg-white px-3 text-sm text-slate-800 focus:border-amber-500 focus:outline-none"
          >
            <option value="m">Male</option>
            <option value="f">Female</option>
            <option value="u">Unisex</option>
          </select>
          <select
            value={newOrigin}
            onChange={(e) =>
              setNewOrigin(e.target.value as NameEntry["origin"])
            }
            className="min-h-[44px] rounded-xl border border-slate-300 bg-white px-3 text-sm text-slate-800 focus:border-amber-500 focus:outline-none"
          >
            <option value="muslim">Muslim / Arabic</option>
            <option value="hindu">Hindu / Sanskrit</option>
            <option value="bangla">Bangla</option>
            <option value="indigenous">Indigenous</option>
            <option value="modern">Modern</option>
          </select>
          <button
            type="submit"
            disabled={!newName.trim() || isSavingSingle}
            className="inline-flex min-h-[44px] items-center gap-1.5 rounded-xl bg-amber-500 px-5 text-sm font-semibold text-slate-950 whitespace-nowrap shrink-0 cursor-pointer transition-colors hover:bg-amber-400 disabled:opacity-45"
          >
            {isSavingSingle ? (
              <Loader2 className="h-4 w-4 animate-spin" />
            ) : (
              <Plus className="h-4 w-4" />
            )}
            <span>{copy.addNameButton}</span>
          </button>
          <button
            type="button"
            onClick={() => {
              setShowBulk((prev) => !prev);
              setBulkNotice(null);
              setBulkError(null);
            }}
            className="inline-flex min-h-[44px] items-center gap-1.5 rounded-xl border border-slate-300 bg-white px-4 text-sm font-medium text-slate-700 whitespace-nowrap shrink-0 cursor-pointer transition-colors hover:bg-slate-50"
          >
            <FileSpreadsheet className="h-4 w-4 text-amber-600" />
            <span>{showBulk ? "Close Import" : "CSV / Bulk Import"}</span>
          </button>
        </div>

        {!isSignedIn && (
          <div className="mt-3 flex flex-wrap items-center justify-between gap-3 rounded-xl border border-amber-200 bg-amber-50/70 px-4 py-2.5 text-xs text-amber-950">
            <span>Sign in with Google to add or update names in the shared global database.</span>
            <button
              type="button"
              onClick={onSignIn}
              className="inline-flex items-center gap-1.5 rounded-lg bg-amber-500 px-3 py-1.5 font-semibold text-slate-950 cursor-pointer transition-colors hover:bg-amber-400"
            >
              <LogIn className="h-3.5 w-3.5" />
              <span>Sign in</span>
            </button>
          </div>
        )}
        {singleNotice && (
          <p className="mt-2.5 text-xs font-medium text-emerald-800">{singleNotice}</p>
        )}
        {singleError && (
          <p className="mt-2.5 text-xs font-medium text-rose-700">{singleError}</p>
        )}
      </form>

      {showBulk && (
        <form
          onSubmit={handleBulkImport}
          className="mt-4 rounded-2xl border border-amber-200 bg-amber-50/50 p-5"
        >
          <div className="flex flex-wrap items-center justify-between gap-2">
            <p className="text-sm font-semibold text-slate-900">
              Import from CSV File or Paste a List
            </p>
            <label className="inline-flex cursor-pointer items-center gap-2 text-xs font-medium text-slate-700">
              <input
                type="checkbox"
                checked={autoDetect}
                onChange={(e) => setAutoDetect(e.target.checked)}
                className="h-4 w-4 accent-amber-500"
              />
              <span>Auto-detect missing Male / Female & Origin with AI</span>
            </label>
          </div>

          <p className="mt-1 text-xs leading-relaxed text-slate-600">
            Upload any <span className="font-medium text-slate-800">.csv</span> file (optional columns:{" "}
            <span className="font-medium text-slate-800">name, gender, origin, bangla</span>) or paste names directly below.
            CSV rows that already include gender &amp; origin save immediately without using AI quota.
          </p>

          {/* CSV Drag & Drop / File Picker */}
          <input
            ref={fileInputRef}
            type="file"
            accept=".csv,.txt,text/csv,text/plain"
            onChange={handleCsvInputChange}
            className="hidden"
          />

          <div
            onDragOver={(e) => {
              e.preventDefault();
              setIsDraggingCsv(true);
            }}
            onDragLeave={() => setIsDraggingCsv(false)}
            onDrop={handleCsvDrop}
            onClick={() => fileInputRef.current?.click()}
            role="button"
            tabIndex={0}
            onKeyDown={(e) => {
              if (e.key === "Enter" || e.key === " ") {
                e.preventDefault();
                fileInputRef.current?.click();
              }
            }}
            className={`mt-3 flex cursor-pointer flex-wrap items-center justify-between gap-3 rounded-xl border-2 border-dashed px-4 py-3.5 transition-colors ${
              isDraggingCsv
                ? "border-amber-500 bg-amber-100/70"
                : csvPreview
                  ? "border-emerald-300 bg-emerald-50/70"
                  : "border-amber-300/80 bg-white hover:border-amber-400 hover:bg-amber-50/40"
            }`}
          >
            <div className="flex items-center gap-3">
              <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-amber-100 text-amber-700">
                <FileSpreadsheet className="h-5 w-5" />
              </div>
              {csvPreview ? (
                <div>
                  <p className="text-xs font-semibold text-slate-900">
                    {csvFileName} · {csvPreview.items.length.toLocaleString()} unique name
                    {csvPreview.items.length === 1 ? "" : "s"} ready
                  </p>
                  <p className="text-[11px] text-slate-600">
                    Detected: {csvPreview.detectedColumns.join(", ")} · Click to replace file
                  </p>
                </div>
              ) : (
                <div>
                  <p className="text-xs font-semibold text-slate-900">
                    Click to upload a .csv file or drag &amp; drop here
                  </p>
                  <p className="text-[11px] text-slate-500">
                    Supports comma, semicolon, or tab separated files up to 5 MB
                  </p>
                </div>
              )}
            </div>

            {csvPreview ? (
              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  clearCsvSelection();
                }}
                aria-label="Remove CSV file"
                className="inline-flex h-8 w-8 items-center justify-center rounded-lg border border-slate-200 bg-white text-slate-500 cursor-pointer hover:bg-slate-100 hover:text-slate-800"
              >
                <X className="h-4 w-4" />
              </button>
            ) : (
              <span className="rounded-lg border border-amber-300 bg-amber-50 px-3 py-1.5 text-xs font-semibold text-amber-950">
                Choose CSV
              </span>
            )}
          </div>

          {!csvPreview && (
            <textarea
              value={bulkText}
              onChange={(e) => setBulkText(e.target.value)}
              rows={3}
              placeholder={"Or paste names here:\nMohammad\nSharmin\nJannatul\nAbdul\nFatema"}
              className="mt-3 w-full rounded-xl border border-slate-300 bg-white p-3 text-sm text-slate-900 placeholder:text-slate-400 focus:border-amber-500 focus:outline-none focus:ring-2 focus:ring-amber-200"
            />
          )}

          <div className="mt-3 flex flex-wrap items-center gap-3">
            {!autoDetect && (
              <>
                <select
                  value={bulkGender}
                  onChange={(e) =>
                    setBulkGender(e.target.value as "m" | "f" | "u")
                  }
                  className="min-h-[42px] rounded-xl border border-slate-300 bg-white px-3 text-sm text-slate-800 focus:border-amber-500 focus:outline-none"
                >
                  <option value="u">Unisex / Mixed</option>
                  <option value="m">Male</option>
                  <option value="f">Female</option>
                </select>
                <select
                  value={bulkOrigin}
                  onChange={(e) =>
                    setBulkOrigin(e.target.value as NameEntry["origin"])
                  }
                  className="min-h-[42px] rounded-xl border border-slate-300 bg-white px-3 text-sm text-slate-800 focus:border-amber-500 focus:outline-none"
                >
                  <option value="bangla">Bangla / Mixed</option>
                  <option value="muslim">Muslim / Arabic</option>
                  <option value="hindu">Hindu / Sanskrit</option>
                  <option value="modern">Modern</option>
                </select>
              </>
            )}
            <button
              type="submit"
              disabled={(!bulkText.trim() && !csvPreview) || isClassifying}
              className="inline-flex min-h-[42px] items-center gap-1.5 rounded-xl bg-amber-500 px-5 text-sm font-semibold text-slate-950 whitespace-nowrap shrink-0 cursor-pointer transition-colors hover:bg-amber-400 disabled:opacity-45"
            >
              {isClassifying ? (
                <Loader2 className="h-4 w-4 animate-spin" />
              ) : (
                <Upload className="h-4 w-4" />
              )}
              <span>
                {isClassifying
                  ? bulkProgress || "Detecting & Saving..."
                  : csvPreview
                    ? `Import ${csvPreview.items.length.toLocaleString()} Names from CSV`
                    : "Import Names"}
              </span>
            </button>
            {bulkNotice && (
              <span className="text-xs font-medium text-emerald-800">
                {bulkNotice}
              </span>
            )}
            {bulkError && (
              <span className="text-xs font-medium text-rose-700">
                {bulkError}
              </span>
            )}
          </div>
        </form>
      )}

      {/* Search + Filters */}
      <div className="mt-6 flex flex-wrap items-center justify-between gap-4">
        <div className="relative min-w-[240px] flex-1">
          <Search className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
          <input
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder={copy.searchPlaceholder}
            className="min-h-[44px] w-full rounded-xl border border-slate-200 bg-white pl-10 pr-4 text-sm text-slate-900 placeholder:text-slate-400 focus:border-amber-500 focus:outline-none focus:ring-2 focus:ring-amber-200"
          />
        </div>

        <div className="inline-flex items-center gap-1 rounded-xl border border-slate-200 bg-white p-1">
          {(
            [
              ["all", copy.filterAll],
              ["m", copy.filterMale],
              ["f", copy.filterFemale],
              ["u", copy.filterUnisex],
            ] as const
          ).map(([val, label]) => (
            <button
              key={val}
              type="button"
              onClick={() => setGenderFilter(val)}
              className={`min-h-[36px] rounded-lg px-3 text-xs font-semibold cursor-pointer transition-colors ${
                genderFilter === val
                  ? "bg-amber-500 text-slate-950"
                  : "text-slate-600 hover:bg-slate-100 hover:text-slate-900"
              }`}
            >
              {label}
            </button>
          ))}
        </div>
      </div>

      {/* Results grid */}
      <p className="mt-4 text-xs text-slate-500 tabular-nums">
        {copy.showingLabel} {Math.min(filtered.length, 200).toLocaleString()} {copy.ofLabel}{" "}
        {filtered.length.toLocaleString()}
      </p>

      <div className="mt-3 grid grid-cols-2 gap-3 sm:grid-cols-3 md:grid-cols-4">
        {filtered.slice(0, 200).map((item) => (
          <div
            key={`${item.name}-${item.gender}`}
            className="rounded-xl border border-slate-200 bg-white px-4 py-3"
          >
            <p className="truncate font-medium text-slate-900">{item.name}</p>
            <p className="mt-0.5 truncate text-xs text-slate-500 capitalize">
              {item.gender === "m" ? "Boy" : item.gender === "f" ? "Girl" : "Unisex"}{" "}
              · {item.origin}
              {item.custom ? " · Saved" : ""}
            </p>
          </div>
        ))}
      </div>
    </main>
  );
}
