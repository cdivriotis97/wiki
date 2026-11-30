// Custom markdownlint rule: headings are not numbered, not bold and do not end with a colon.
// "## 1. Scope", "### A. DKIM", "### **Title**" and "## Parameters:" are reported.
"use strict";

module.exports = {
  names: ["wiki-headings"],
  description: "Headings: no numbering, no bold, no trailing colon",
  tags: ["headings"],
  parser: "none",
  function: (params, onError) => {
    let fence = null;
    params.lines.forEach((line, index) => {
      const fenceMatch = line.match(/^\s*(`{3,}|~{3,})/);
      if (fenceMatch) {
        if (fence === null) fence = fenceMatch[1][0];
        else if (fenceMatch[1][0] === fence) fence = null;
        return;
      }
      if (fence !== null) return;
      const heading = line.match(/^#{1,6}\s+(.*?)\s*#*\s*$/);
      if (!heading) return;
      const text = heading[1];
      const lineNumber = index + 1;
      if (/^(\d+|[A-Z])[.)]\s/.test(text)) onError({ lineNumber, detail: "Numbered heading", context: line });
      if (/\*\*|__/.test(text)) onError({ lineNumber, detail: "Bold in a heading", context: line });
      if (/:$/.test(text)) onError({ lineNumber, detail: "Heading ends with a colon", context: line });
    });
  },
};
