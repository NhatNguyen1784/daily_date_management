import "dotenv/config";
import express from "express";
import cors from "cors";
import mongoose from "mongoose";
import multer from "multer";
import XLSX from "xlsx";

const app = express();
const PORT = process.env.PORT || 5000;

app.use(cors({ origin: process.env.CLIENT_ORIGIN || "http://localhost:5173" }));
app.use(express.json({ limit: "2mb" }));

const { Schema } = mongoose;

const ProductSchema = new Schema({
  materialCode: { type: String, required: true, unique: true, trim: true },
  name: { type: String, required: true, trim: true },
  unit: { type: String, default: "" },
  category: { type: String, default: "" },
  enabled: { type: Boolean, default: true },

  // Thời gian bảo quản tính bằng ngày
  shelfLifeDays: {
    type: Number,
    required: true,
    min: 1,
    validate: {
      validator: Number.isInteger,
      message: "Hạn bảo quản phải là số ngày nguyên."
    }
  },

  createdAt: { type: Date, default: Date.now },
  updatedAt: { type: Date, default: Date.now }
});

const EmployeeSchema = new Schema({
  name: { type: String, required: true, trim: true },
  employeeCode: { type: String, trim: true, default: "" },
  isActive: { type: Boolean, default: true },
  createdAt: { type: Date, default: Date.now }
});

const BatchSchema = new Schema({
  fileName: String,
  receivedAt: { type: Date, required: true },
  performedBy: { type: Schema.Types.ObjectId, ref: "Employee", required: true },
  status: { type: String, enum: ["CONFIRMED"], default: "CONFIRMED" },
  totalProducts: Number,
  totalLabels: Number,
  createdAt: { type: Date, default: Date.now }
});

const DateLabelSchema = new Schema({
  batchId: { type: Schema.Types.ObjectId, ref: "Batch", required: true },
  productId: { type: Schema.Types.ObjectId, ref: "Product", required: true },
  materialCode: String,
  productName: String,
  unit: String,
  orderQuantity: Number,
  receivedAt: { type: Date, required: true },
  expiryAt: { type: Date, required: true },
  shelfLifeDays: Number,
  performedBy: { type: Schema.Types.ObjectId, ref: "Employee", required: true },
  performedByName: String,
  printQuantity: { type: Number, min: 1, required: true },
  createdAt: { type: Date, default: Date.now },
})

const Product = mongoose.model("Product", ProductSchema);
const Employee = mongoose.model("Employee", EmployeeSchema);
const Batch = mongoose.model("Batch", BatchSchema);
const DateLabel = mongoose.model("DateLabel", DateLabelSchema);

const upload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 10 * 1024 * 1024 },
  fileFilter: (_req, file, cb) => {
    const ok = /\.(xlsx|xls)$/i.test(file.originalname);
    cb(ok ? null : new Error("Chỉ hỗ trợ file .xlsx hoặc .xls"), ok);
  }
});

const clean = (v) => String(v ?? "").normalize("NFC").trim().replace(/\s+/g, " ");
const cleanCode = (v) => clean(v).toUpperCase();

app.get("/api/health", (_req, res) => res.json({ ok: true }));

// Products
app.get("/api/products", async (_req, res, next) => {
  try { res.json(await Product.find().sort({ name: 1 })); } catch (e) { next(e); }
});
app.post("/api/products", async (req, res, next) => {
  try {
    const data = {
      materialCode: cleanCode(req.body.materialCode),
      name: clean(req.body.name),
      unit: clean(req.body.unit),
      category: clean(req.body.category),
      enabled: req.body.enabled !== false,
      shelfLifeDays: Number(req.body.shelfLifeDays)
    };
    if (!data.materialCode || !data.name || !Number.isFinite(data.shelfLifeDays) || data.shelfLifeDays <= 0)
      return res.status(400).json({ message: "Mã vật tư, tên và số ngày bảo quản hợp lệ là bắt buộc." });
    const product = await Product.create(data);
    res.status(201).json(product);
  } catch (e) { next(e); }
});
app.put("/api/products/:id", async (req, res, next) => {
  try {
    const data = {
      materialCode: cleanCode(req.body.materialCode),
      name: clean(req.body.name),
      unit: clean(req.body.unit),
      category: clean(req.body.category),
      enabled: req.body.enabled !== false,
      shelfLifeDays: Number(req.body.shelfLifeDays),
      updatedAt: new Date()
    };
    const product = await Product.findByIdAndUpdate(req.params.id, data, { new: true, runValidators: true });
    if (!product) return res.status(404).json({ message: "Không tìm thấy sản phẩm." });
    res.json(product);
  } catch (e) { next(e); }
});
app.delete("/api/products/:id", async (req, res, next) => {
  try {
    const product = await Product.findByIdAndUpdate(req.params.id, { enabled: false }, { new: true });
    if (!product) return res.status(404).json({ message: "Không tìm thấy sản phẩm." });
    res.json(product);
  } catch (e) { next(e); }
});

// Employees
app.get("/api/employees", async (_req, res, next) => {
  try { res.json(await Employee.find().sort({ name: 1 })); } catch (e) { next(e); }
});
app.post("/api/employees", async (req, res, next) => {
  try {
    const name = clean(req.body.name);
    if (!name) return res.status(400).json({ message: "Vui lòng nhập tên nhân viên." });
    res.status(201).json(await Employee.create({ name, employeeCode: clean(req.body.employeeCode) }));
  } catch (e) { next(e); }
});
app.put("/api/employees/:id", async (req, res, next) => {
  try {
    const employee = await Employee.findByIdAndUpdate(req.params.id, {
      name: clean(req.body.name), employeeCode: clean(req.body.employeeCode),
      isActive: req.body.isActive !== false
    }, { new: true, runValidators: true });
    if (!employee) return res.status(404).json({ message: "Không tìm thấy nhân viên." });
    res.json(employee);
  } catch (e) { next(e); }
});

// Parse order Excel. Template columns: B=code, D=name, O=unit, Q=quantity.
// ---------- Helpers ----------
// Chuẩn hóa mạnh: bỏ khoảng trắng/ký tự ẩn, đổi hoa, bỏ ký tự đặc biệt.
// Dùng chung cho cả mã trong Excel và mã trong DB để chắc chắn so khớp cùng quy tắc.
const normalizeCode = (v) =>
  String(v ?? "")
    .normalize("NFKC")
    .replace(/[\s\u00A0\u200B-\u200D\uFEFF]/g, "")
    .toUpperCase();

// Chuẩn hóa văn bản hiển thị (tên, đơn vị)
const normalizeText = (v) =>
  String(v ?? "")
    .normalize("NFKC")
    .replace(/[\u00A0\u200B-\u200D\uFEFF]/g, " ")
    .replace(/\s+/g, " ")
    .trim();

// Mã "lỏng" hơn nữa, chỉ dùng để GỢI Ý khi không khớp (bỏ cả ký tự đặc biệt)
const looseKey = (v) => normalizeCode(v).replace(/[^A-Z0-9]/g, "");

// Parse số lượng: hỗ trợ cả number lẫn chuỗi như "1,000" / "1.000,5" / "2 kg"
// Trả về { blank, value, error }
function parseQuantity(raw) {
  if (raw === null || raw === undefined || String(raw).trim() === "") {
    return { blank: true, value: 0 };
  }
  if (typeof raw === "number") {
    return Number.isFinite(raw) ? { blank: false, value: raw } : { blank: false, error: `Số lượng không hợp lệ: "${raw}"` };
  }
  // Chuỗi: chỉ chấp nhận khi toàn bộ chuỗi là số (tránh đoán sai locale)
  const s = String(raw).trim();
  if (/^-?\d+(\.\d+)?$/.test(s)) return { blank: false, value: Number(s) };
  return { blank: false, error: `Số lượng không phải là số: "${s}"` };
}

// ---------- Cấu hình mẫu phiếu ----------
const COL = { stt: 0, code: 1, name: 3, unit: 14, qty: 16 };

// ---------- Route ----------
app.post("/api/import/preview", upload.single("file"), async (req, res, next) => {
  try {
    if (!req.file)
      return res.status(400).json({ message: "Vui lòng chọn file Excel." })

    const workbook = XLSX.read(req.file.buffer, {
      type: "buffer",
      cellDates: true,
    })
    const sheetName = workbook.SheetNames.includes("Main")
      ? "Main"
      : workbook.SheetNames[0]
    const sheet = workbook.Sheets[sheetName]
    if (!sheet)
      return res.status(400).json({ message: "File Excel không có sheet nào." })

    // Tính lại vùng đọc từ các ô thực tế.
    function fixSheetRange(sheet) {
      let minR = Infinity,
        minC = Infinity,
        maxR = -1,
        maxC = -1
      for (const key of Object.keys(sheet)) {
        if (key[0] === "!") continue
        const { r, c } = XLSX.utils.decode_cell(key)
        if (r < minR) minR = r
        if (c < minC) minC = c
        if (r > maxR) maxR = r
        if (c > maxC) maxC = c
      }
      if (maxR >= 0) {
        sheet["!ref"] = XLSX.utils.encode_range({
          s: { r: 0, c: 0 },
          e: { r: maxR, c: Math.max(maxC, 19) },
        })
      }
    }

    fixSheetRange(sheet)
    const rows = XLSX.utils.sheet_to_json(sheet, {
      header: 1,
      defval: null,
      raw: true,
    })

    // Chỉ lấy các trường cần thiết, dùng lean() cho nhanh
    const products = await Product.find()
      .select("materialCode name enabled shelfLifeDays")
      .lean()

    const byCode = new Map()
    const byLoose = new Map()
    const duplicateDbCodes = new Set()
    for (const p of products) {
      const key = normalizeCode(p.materialCode)
      if (!key) continue
      if (byCode.has(key)) duplicateDbCodes.add(key) // cảnh báo: DB có mã trùng
      byCode.set(key, p)
      byLoose.set(looseKey(p.materialCode), p)
    }
    const parsed = []
    const unmatched = []
    const skipped = []
    const mergedIndex = new Map() // productId -> vị trí trong parsed (để gộp mã trùng)
    let ignoredRows = 0 // dòng không phải dữ liệu / không đặt hàng

    for (let i = 0; i < rows.length; i++) {
      const row = rows[i] || []

      if (i >= 12 && i <= 20)
        console.log(
          "[debug] dòng",
          i + 1,
          "A=",
          JSON.stringify(row[0]),
          "B=",
          JSON.stringify(row[1]),
          "Q=",
          JSON.stringify(row[16]),
        )
      // 1. Chỉ xử lý dòng dữ liệu thật: cột A là số thứ tự (số)
      if (typeof row[COL.stt] !== "number") {
        ignoredRows++
        continue
      }

      const rawCode = row[COL.code]
      const code = normalizeCode(rawCode)

      const name = normalizeText(row[COL.name])
      const unit = normalizeText(row[COL.unit])
      const qty = parseQuantity(row[COL.qty])
      const rowNumber = i + 1

      // 2. Số lượng trống hoặc 0 nghĩa là không đặt hàng: bỏ qua im lặng
      if (qty.blank || (!qty.error && qty.value === 0)) {
        ignoredRows++
        continue
      }

      // 3. Kiểm tra lỗi dữ liệu thật sự
      const reasons = []
      if (!code) reasons.push("Thiếu mã vật tư")
      if (!name) reasons.push("Thiếu tên vật tư")
      if (qty.error) reasons.push(qty.error)
      else if (qty.value < 0) reasons.push("Số lượng không được âm")

      if (reasons.length) {
        skipped.push({
          rowNumber,
          materialCode: code,
          excelName: name,
          rawQuantity: row[COL.qty],
          reason: reasons.join("; "),
        })
        continue
      }

      const item = {
        rowNumber,
        materialCode: code,
        excelName: name,
        unit,
        quantity: qty.value,
      }

      // 4. Đối chiếu với danh mục
      const product = byCode.get(code)

      if (!product) {
        const near = byLoose.get(looseKey(rawCode))
        unmatched.push({
          ...item,
          rawCode: JSON.stringify(rawCode), // lộ rõ khoảng trắng / ký tự ẩn
          reason: near
            ? `Gần khớp với "${near.materialCode}" (${near.name}) nhưng khác định dạng mã.`
            : "Chưa có mã vật tư trong danh mục sản phẩm.",
          suggestion: near ? near.materialCode : null,
        })
        continue
      }

      if (!product.enabled) {
        unmatched.push({
          ...item,
          rawCode: JSON.stringify(rawCode),
          reason: "Sản phẩm đang bị tắt tạo date.",
          suggestion: null,
        })
        continue
      }

      // 5. Gộp các dòng trùng mã (cộng dồn số lượng) để tránh trùng key ở frontend
      const pid = String(product._id)
      if (mergedIndex.has(pid)) {
        const existing = parsed[mergedIndex.get(pid)]
        existing.quantity += item.quantity
        existing.rowNumbers.push(rowNumber)
        continue
      }

      mergedIndex.set(pid, parsed.length)
      parsed.push({
        ...item,
        rowNumbers: [rowNumber],
        productId: product._id,
        productName: product.name,
        shelfLifeDays: product.shelfLifeDays,
        printQuantity: 1,
      })
    }

    // 6. Log chẩn đoán khi có mã không khớp (xóa hoặc hạ mức log khi chạy ổn định)
    if (unmatched.length) {
      console.log(
        `[import] DB: ${products.length} sản phẩm | khớp: ${parsed.length} | chưa khớp: ${unmatched.length}`,
      )
      console.log(
        "[import] Mã DB mẫu:",
        products.slice(0, 5).map((p) => JSON.stringify(p.materialCode)),
      )
      console.log(
        "[import] Mã chưa khớp mẫu:",
        unmatched.slice(0, 5).map((x) => x.rawCode),
      )
    }

    console.log("[debug] kết quả:", {
      rows: rows.length,
      ignoredRows,
      items: parsed.length,
      unmatched: unmatched.length,
      skipped: skipped.length,
      itemCodes: parsed.map((x) => x.materialCode),
    })

    res.json({
      fileName: req.file.originalname,
      sheetName,
      totalRows: parsed.length + unmatched.length + skipped.length,
      ignoredRows,
      items: parsed,
      unmatched,
      skipped,
      warnings: duplicateDbCodes.size
        ? [
            `Danh mục có ${duplicateDbCodes.size} mã vật tư bị trùng sau khi chuẩn hóa: ${[...duplicateDbCodes].join(", ")}`,
          ]
        : [],
    })
  } catch (e) { next(e); }
});

// Confirm batch and create immutable date snapshots.
app.post("/api/batches", async (req, res, next) => {
  try {
    const { fileName, receivedAt, performedBy, items } = req.body;
    const received = new Date(receivedAt);
    if (!receivedAt || Number.isNaN(received.getTime())) return res.status(400).json({ message: "Ngày giờ nhận hàng không hợp lệ." });
    const employee = await Employee.findById(performedBy);
    if (!employee || !employee.isActive) return res.status(400).json({ message: "Vui lòng chọn nhân viên đang hoạt động." });
    if (!Array.isArray(items) || items.length === 0) return res.status(400).json({ message: "Không có sản phẩm hợp lệ để tạo date." });

    const prepared = [];
    for (const item of items) {
      const product = await Product.findById(item.productId);
      const printQuantity = Math.floor(Number(item.printQuantity));
      if (!product || !product.enabled) return res.status(400).json({ message: `Sản phẩm ${item.productName || ""} không còn hợp lệ.` });
      if (!Number.isInteger(printQuantity) || printQuantity < 1 || printQuantity > 500)
        return res.status(400).json({ message: `Số lượng tem của ${product.name} phải từ 1 đến 500.` });
      const expiryAt = new Date(received.getTime() + product.shelfLifeDays * 24 * 60 * 60 * 1000);
      prepared.push({
        productId: product._id, materialCode: product.materialCode,
        productName: product.name, unit: product.unit,
        orderQuantity: Number(item.quantity) || 0,
        receivedAt: received, expiryAt,
        shelfLifeDays: product.shelfLifeDays,
        performedBy: employee._id, performedByName: employee.name,
        printQuantity
      });
    }

    const batch = await Batch.create({
      fileName: clean(fileName), receivedAt: received, performedBy: employee._id,
      totalProducts: prepared.length,
      totalLabels: prepared.reduce((sum, x) => sum + x.printQuantity, 0)
    });
    const labels = await DateLabel.insertMany(prepared.map(x => ({ ...x, batchId: batch._id })));
    res.status(201).json({ batch, labels });
  } catch (e) { next(e); }
});

app.get("/api/batches", async (_req, res, next) => {
  try {
    const batches = await Batch.find().populate("performedBy", "name").sort({ createdAt: -1 }).limit(100);
    res.json(batches);
  } catch (e) { next(e); }
});
app.get("/api/batches/:id", async (req, res, next) => {
  try {
    const batch = await Batch.findById(req.params.id).populate("performedBy", "name");
    if (!batch) return res.status(404).json({ message: "Không tìm thấy lần tạo date." });
    const labels = await DateLabel.find({ batchId: batch._id }).sort({ productName: 1 });
    res.json({ batch, labels });
  } catch (e) { next(e); }
});

app.use((err, _req, res, _next) => {
  console.error(err);
  if (err.code === 11000) return res.status(409).json({ message: "Mã vật tư đã tồn tại." });
  res.status(500).json({ message: err.message || "Lỗi máy chủ." });
});

mongoose.connect(process.env.MONGODB_URI || "mongodb://127.0.0.1:27017/date_management")
  .then(() => app.listen(PORT, () => console.log(`API running at http://localhost:${PORT}`)))
  .catch(err => { console.error("Không kết nối được MongoDB:", err.message); process.exit(1); });
