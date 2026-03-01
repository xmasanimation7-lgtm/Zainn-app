/**
 * Excel Export Utility
 * 
 * Uses the `exceljs` library (actively maintained, no known vulnerabilities)
 * to generate proper .xlsx files.
 * 
 * HOW TO USE:
 *   import { exportToExcel } from "@/lib/exportExcel";
 *   exportToExcel(data, columns, "filename");
 * 
 * HOW TO ADD A NEW EXPORT:
 * 1. Define your columns: { header: string, key: string }[]
 * 2. Transform your data into flat objects matching the keys
 * 3. Call exportToExcel(data, columns, filename)
 */
import ExcelJS from "exceljs";

interface ExportColumn {
  header: string;
  key: string;
}

/**
 * Trigger download of a Blob as a file.
 */
function downloadBlob(blob: Blob, filename: string) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}

/**
 * Exports data to an Excel (.xlsx) file and triggers download.
 * @param data - Array of objects to export
 * @param columns - Column definitions with header labels and data keys
 * @param filename - Filename without extension
 * @param sheetName - Optional sheet name (defaults to "Sheet1")
 */
export async function exportToExcel(
  data: Record<string, unknown>[],
  columns: ExportColumn[],
  filename: string,
  sheetName: string = "Sheet1"
) {
  const workbook = new ExcelJS.Workbook();
  const sheet = workbook.addWorksheet(sheetName);

  // Set up columns
  sheet.columns = columns.map((col) => ({
    header: col.header,
    key: col.key,
    width: Math.min(
      Math.max(
        col.header.length,
        ...data.map((item) => String(item[col.key] ?? "").length)
      ) + 2,
      50
    ),
  }));

  // Add data rows
  data.forEach((item) => {
    const row: Record<string, string> = {};
    columns.forEach((col) => {
      const value = item[col.key];
      row[col.key] = value === null || value === undefined ? "" : String(value);
    });
    sheet.addRow(row);
  });

  // Style header row
  sheet.getRow(1).font = { bold: true };

  // Generate and download
  const buffer = await workbook.xlsx.writeBuffer();
  const blob = new Blob([buffer], {
    type: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
  });
  downloadBlob(blob, `${filename}.xlsx`);
}

/**
 * Exports multiple sheets to a single Excel file.
 */
export async function exportMultiSheetExcel(
  sheets: { name: string; data: Record<string, unknown>[]; columns: ExportColumn[] }[],
  filename: string
) {
  const workbook = new ExcelJS.Workbook();

  sheets.forEach((sheetDef) => {
    const sheet = workbook.addWorksheet(sheetDef.name);

    sheet.columns = sheetDef.columns.map((col) => ({
      header: col.header,
      key: col.key,
      width: Math.min(
        Math.max(
          col.header.length,
          ...sheetDef.data.map((item) => String(item[col.key] ?? "").length)
        ) + 2,
        50
      ),
    }));

    sheetDef.data.forEach((item) => {
      const row: Record<string, string> = {};
      sheetDef.columns.forEach((col) => {
        const value = item[col.key];
        row[col.key] = value === null || value === undefined ? "" : String(value);
      });
      sheet.addRow(row);
    });

    sheet.getRow(1).font = { bold: true };
  });

  const buffer = await workbook.xlsx.writeBuffer();
  const blob = new Blob([buffer], {
    type: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
  });
  downloadBlob(blob, `${filename}.xlsx`);
}
