import React, { useEffect, useMemo, useState } from "react";
import {
  LayoutDashboard, Upload, Package, Users, History, Printer, Plus,
  RefreshCw, Search, AlertTriangle, CheckCircle2, FileSpreadsheet,
  CalendarClock, Trash2, Pencil, X, Save, Eye
} from "lucide-react";

const API_BASE_URL = import.meta.env.VITE_API_URL || "";

const api = async (url, options = {}) => {
  const res = await fetch(`${API_BASE_URL}${url}`, options);
  const data = await res.json().catch(() => ({}));

  if (!res.ok) {
    throw new Error(data.message || "Có lỗi xảy ra.");
  }

  return data;
};
const fmt = (value) => value ? new Date(value).toLocaleString("vi-VN", { dateStyle: "short", timeStyle: "short" }) : "—";
const toLocalInput = (d = new Date()) => {
  const date = new Date(d.getTime() - d.getTimezoneOffset() * 60000);
  return date.toISOString().slice(0, 16);
};

function App() {
  const [page, setPage] = useState("dashboard");
  const [products, setProducts] = useState([]);
  const [employees, setEmployees] = useState([]);
  const [batches, setBatches] = useState([]);
  const [loading, setLoading] = useState(false);
  const [notice, setNotice] = useState("");
  const [error, setError] = useState("");
  const [selectedBatch, setSelectedBatch] = useState(null);
  const [labels, setLabels] = useState([]);
  const [batchInfo, setBatchInfo] = useState(null);

  const refresh = async () => {
    setLoading(true);
    try {
      const [p, e, b] = await Promise.all([
        api("/api/products"), api("/api/employees"), api("/api/batches")
      ]);
      setProducts(p); setEmployees(e); setBatches(b);
    } catch (e) { setError(e.message); }
    finally { setLoading(false); }
  };
  useEffect(() => { refresh(); }, []);
  const flash = (msg) => { setNotice(msg); setError(""); window.setTimeout(() => setNotice(""), 3500); };
  const fail = (e) => { setError(e.message || String(e)); setNotice(""); };

  const openBatch = async (id) => {
    try {
      const result = await api(`/api/batches/${id}`);
      setBatchInfo(result.batch); setLabels(result.labels); setSelectedBatch(id); setPage("print");
    } catch (e) { fail(e); }
  };

  const nav = [
    ["dashboard", "Tổng quan", LayoutDashboard],
    ["import", "Import & tạo date", Upload],
    ["products", "Danh mục sản phẩm", Package],
    ["employees", "Nhân viên", Users],
    ["history", "Lịch sử date", History]
  ];

  return <div className="app-shell">
    <aside className="sidebar">
      <div className="brand"><div className="brand-mark">D</div><div><b>DATE MANAGER</b><small>SASIN • 254 HOÀNG DIỆU 2</small></div></div>
      <div className="nav-caption">MENU CHÍNH</div>
      {nav.map(([id, title, Icon]) => <button key={id} className={`nav-item ${page === id ? "active" : ""}`} onClick={() => setPage(id)}><Icon size={18}/>{title}</button>)}
      <div className="sidebar-bottom"><div className="status-dot"/> Hệ thống quản lý date <small>Phiên bản MVP 1.0</small></div>
    </aside>
    <main className="main">
      <header className="topbar"><div><span className="muted">Sasin / </span><b>{nav.find(x => x[0] === page)?.[1] || "In date"}</b></div><button className="icon-btn" onClick={refresh} title="Làm mới"><RefreshCw size={17}/></button></header>
      <div className="content">
        {notice && <div className="alert success"><CheckCircle2 size={17}/>{notice}</div>}
        {error && <div className="alert danger"><AlertTriangle size={17}/>{error}<button onClick={() => setError("")}><X size={15}/></button></div>}
        {page === "dashboard" && <Dashboard products={products} employees={employees} batches={batches} onImport={() => setPage("import")} onOpen={openBatch}/>}
        {page === "import" && <ImportPage products={products} employees={employees} onDone={async (id) => { await refresh(); await openBatch(id); flash("Đã tạo batch date thành công."); }} onError={fail}/>}
        {page === "products" && <ProductsPage products={products} onRefresh={refresh} onError={fail} onSuccess={flash}/>}
        {page === "employees" && <EmployeesPage employees={employees} onRefresh={refresh} onError={fail} onSuccess={flash}/>}
        {page === "history" && <HistoryPage batches={batches} onOpen={openBatch}/>}
        {page === "print" && <PrintPage batch={batchInfo} labels={labels} onBack={() => setPage("history")}/>}
      </div>
    </main>
  </div>;
}

function PageTitle({ title, desc, action }) {
  return <div className="page-title"><div><h1>{title}</h1><p>{desc}</p></div>{action}</div>;
}
function Stat({ label, value, hint, Icon }) {
  return <div className="stat-card"><div className="stat-top"><span>{label}</span><Icon size={19}/></div><strong>{value}</strong><small>{hint}</small></div>;
}
function Dashboard({ products, employees, batches, onImport, onOpen }) {
  const labels = batches.reduce((s, b) => s + (b.totalLabels || 0), 0);
  return <>
    <PageTitle title="Tổng quan" desc="Theo dõi hoạt động tạo và in date nguyên liệu." action={<button className="btn primary" onClick={onImport}><Upload size={17}/> Import phiếu đặt hàng</button>}/>
    <div className="stats-grid">
      <Stat label="Sản phẩm trong danh mục" value={products.length} hint={`${products.filter(p => p.enabled).length} đang hoạt động`} Icon={Package}/>
      <Stat label="Nhân viên" value={employees.filter(e => e.isActive).length} hint="Có thể chọn khi tạo date" Icon={Users}/>
      <Stat label="Lần tạo date" value={batches.length} hint="Tối đa 100 lần gần nhất" Icon={History}/>
      <Stat label="Tổng tem đã tạo" value={labels} hint="Theo lịch sử lưu trữ" Icon={Printer}/>
    </div>
    <section className="panel"><div className="panel-heading"><div><h2>Lịch sử gần đây</h2><p>Các lần import và tạo date gần nhất</p></div></div>
      {batches.length ? <div className="table-wrap"><table><thead><tr><th>Ngày tạo</th><th>File Excel</th><th>Ngày giờ nhận hàng</th><th>Người thực hiện</th><th>Số sản phẩm</th><th>Số tem</th><th></th></tr></thead><tbody>{batches.slice(0,8).map(b => <tr key={b._id}><td>{fmt(b.createdAt)}</td><td>{b.fileName || "—"}</td><td>{fmt(b.receivedAt)}</td><td>{b.performedBy?.name || "—"}</td><td>{b.totalProducts}</td><td>{b.totalLabels}</td><td><button className="text-btn" onClick={() => onOpen(b._id)}>Xem / in</button></td></tr>)}</tbody></table></div> : <Empty text="Chưa có dữ liệu. Hãy import phiếu đặt hàng đầu tiên."/>}
    </section>
    <div className="tip"><CheckCircle2 size={18}/>
    <div><b>Quy tắc tính hạn sử dụng</b><p>
  Hạn sử dụng = thời điểm nhận hàng thực tế + số ngày bảo quản đã cấu hình
  cho sản phẩm (1 ngày = 24 giờ).
</p></div></div>
  </>;
}

function ImportPage({ products, employees, onDone, onError }) {
  const [file, setFile] = useState(null);
  const [preview, setPreview] = useState(null);
  const [receivedAt, setReceivedAt] = useState(toLocalInput());
  const [employeeId, setEmployeeId] = useState("");
  const [busy, setBusy] = useState(false);
  const [search, setSearch] = useState("");
  useEffect(() => { if (!employeeId && employees.length) setEmployeeId(employees.find(e => e.isActive)?._id || ""); }, [employees]);
  const updateQty = (id, value) => setPreview(p => ({ ...p, items: p.items.map(x => x.productId === id ? { ...x, printQuantity: value } : x) }));
  const filtered = preview?.items.filter(x => `${x.productName} ${x.materialCode}`.toLowerCase().includes(search.toLowerCase())) || [];
  const doPreview = async () => {
    if (!file) return onError(new Error("Vui lòng chọn file Excel."));
    setBusy(true);
    try {
      const fd = new FormData(); fd.append("file", file);
      const data = await api("/api/import/preview", { method: "POST", body: fd });
      setPreview(data);
    } catch (e) { onError(e); } finally { setBusy(false); }
  };
  const confirm = async () => {
    if (!preview?.items.length) return onError(new Error("Không có sản phẩm đã được đối chiếu để tạo date."));
    if (!employeeId) return onError(new Error("Vui lòng tạo và chọn nhân viên thực hiện."));
    if (!receivedAt) return onError(new Error("Vui lòng chọn ngày giờ nhận hàng."));
    setBusy(true);
    try {
      const result = await api("/api/batches", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({
        fileName: preview.fileName, receivedAt: new Date(receivedAt).toISOString(), performedBy: employeeId,
        items: preview.items.map(x => ({ productId: x.productId, quantity: x.quantity, printQuantity: Number(x.printQuantity) }))
      })});
      onDone(result.batch._id);
    } catch (e) { onError(e); } finally { setBusy(false); }
  };
  return <>
    <PageTitle title="Import & tạo date" desc="Tải phiếu yêu cầu nguyên vật liệu Excel để tự động nhận diện sản phẩm."/>
    <div className="workflow-grid">
      <section className="panel">
        <div className="step-heading"><span>1</span><div><h2>Chọn file Excel</h2><p>Hỗ trợ .xlsx và .xls, ưu tiên sheet Main.</p></div></div>
        <label className="upload-zone"><FileSpreadsheet size={32}/><b>{file?.name || "Chọn phiếu đặt hàng Excel"}</b><span>Kéo thả hoặc nhấn để chọn file</span><input type="file" accept=".xlsx,.xls" onChange={e => { setFile(e.target.files?.[0] || null); setPreview(null); }}/></label>
        <button className="btn primary full" disabled={!file || busy} onClick={doPreview}><Search size={17}/>{busy ? "Đang đọc..." : "Đọc và đối chiếu Excel"}</button>
        <div className="field-grid">
          <label>Ngày giờ nhận hàng thực tế<input type="datetime-local" value={receivedAt} onChange={e => setReceivedAt(e.target.value)}/></label>
          <label>Người thực hiện<select value={employeeId} onChange={e => setEmployeeId(e.target.value)}><option value="">-- Chọn nhân viên --</option>{employees.filter(e => e.isActive).map(e => <option key={e._id} value={e._id}>{e.name}</option>)}</select></label>
        </div>
        {!employees.some(e => e.isActive) && <div className="inline-warning">Chưa có nhân viên. Hãy thêm nhân viên trong mục “Nhân viên” trước khi xác nhận.</div>}
      </section>
      <section className="panel">
        <div className="step-heading"><span>2</span><div><h2>Quy tắc đọc file</h2><p>Đang áp dụng theo mẫu phiếu Sasin bạn cung cấp.</p></div></div>
        <div className="mapping-list"><div><b>Cột B</b><span>Mã vật tư – khóa đối chiếu</span></div><div><b>Cột D</b><span>Tên vật tư</span></div><div><b>Cột O</b><span>Đơn vị tính</span></div><div><b>Cột Q</b><span>Số lượng – chỉ lấy lớn hơn 0</span></div></div>
        <div className="tip compact"><AlertTriangle size={17}/><p>Chỉ sản phẩm có mã vật tư đã được khai báo và đang bật tạo date mới xuất hiện trong danh sách hợp lệ.</p></div>
        <div className="small-muted">Số lượng đặt hàng không quyết định số tem. Bạn tự chọn số tem cần in cho từng sản phẩm.</div>
      </section>
    </div>
    {preview && <>
      <section className="panel result-panel">
        <div className="panel-heading"><div><h2>Kết quả đọc Excel</h2><p>{preview.fileName} • Sheet: {preview.sheetName}</p></div>
          <div className="result-count">
            <b>{preview.items.length}</b> hợp lệ <span>•</span>{" "}
            <b>{preview.unmatched.length}</b> cần xử lý
            {preview.skipped?.length > 0 && <> <span>•</span> <b className="text-danger">{preview.skipped.length}</b> dòng lỗi</>}
          </div>
        </div>
        <div className="toolbar"><div className="searchbox"><Search size={16}/><input placeholder="Tìm sản phẩm..." value={search} onChange={e => setSearch(e.target.value)}/></div><span className="small-muted">Tổng số tem: {preview.items.reduce((s,x) => s + (Number(x.printQuantity)||0),0)}</span></div>
        {preview.items.length ? <div className="table-wrap"><table><thead><tr><th>Mã vật tư</th><th>Sản phẩm</th><th>SL đặt</th><th>Hạn bảo quản</th><th>Số tem cần in</th></tr></thead><tbody>{filtered.map(x => <tr key={x.productId}><td className="mono">{x.materialCode}</td><td><b>{x.productName}</b><small className="cell-sub">{x.excelName}</small></td><td>{x.quantity} {x.unit}</td><td>{x.shelfLifeDays} ngày</td><td><input className="qty-input" type="number" min="1" max="500" value={x.printQuantity} onChange={e => updateQty(x.productId, e.target.value)}/></td></tr>)}</tbody></table></div> : <Empty text="Không có sản phẩm hợp lệ. Hãy cấu hình danh mục sản phẩm trước."/>}
        
        {preview.skipped?.length > 0 && (
          <div className="unmatched skipped">
            <h3><AlertTriangle size={17}/> Dòng bị bỏ qua do dữ liệu không hợp lệ ({preview.skipped.length})</h3>
            <div className="inline-warning">
              Các dòng này sẽ <b>không</b> được tạo date. Hãy kiểm tra lại file Excel nếu cần.
            </div>
            <div className="table-wrap">
              <table>
                <thead>
                  <tr><th>Dòng</th><th>Mã vật tư</th><th>Tên trong Excel</th><th>Số lượng gốc</th><th>Lý do</th></tr>
                </thead>
                <tbody>
                  {preview.skipped.map(x => (
                    <tr key={x.rowNumber}>
                      <td className="mono">{x.rowNumber}</td>
                      <td className="mono">{x.materialCode || "—"}</td>
                      <td>{x.excelName || "—"}</td>
                      <td>{x.rawQuantity === null || x.rawQuantity === undefined ? "—" : String(x.rawQuantity)}</td>
                      <td>{x.reason}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        )}
        
        {preview.unmatched.length > 0 && <div className="unmatched"><h3><AlertTriangle size={17}/> Sản phẩm chưa thể tạo date ({preview.unmatched.length})</h3><div className="table-wrap">
          <table>
            <thead>
              <tr>
                <th>Dòng</th><th>Mã (đã chuẩn hóa)</th><th>Mã gốc trong Excel</th>
                <th>Tên trong Excel</th><th>Số lượng</th><th>Lý do</th>
              </tr>
            </thead>
            <tbody>
              {preview.unmatched.map((x, i) => (
                <tr key={i}>
                  <td className="mono">{x.rowNumber}</td>
                  <td className="mono">{x.materialCode}</td>
                  <td className="mono">{x.rawCode}</td>
                  <td>{x.excelName}</td>
                  <td>{x.quantity} {x.unit}</td>
                  <td>{x.reason}</td>
                </tr>
              ))}
            </tbody>
          </table>
            </div>
        </div>}
        <div className="actions-row"><span className="small-muted">Kiểm tra ngày giờ nhận hàng và người thực hiện trước khi xác nhận.</span><button className="btn primary" disabled={busy || !preview.items.length} onClick={confirm}><CheckCircle2 size={17}/> Xác nhận tạo date</button></div>
      </section>
    </>}
  </>;
}

function ProductsPage({ products, onRefresh, onError, onSuccess }) {
  const empty = {
    materialCode: "",
    name: "",
    unit: "kg",
    category: "RAU",
    shelfLifeDays: 7,
    enabled: true
  };
  const [form, setForm] = useState(empty);
  const [editing, setEditing] = useState(null);
  const [query, setQuery] = useState("");
  const [show, setShow] = useState(false);
  const list = products.filter(p => `${p.name} ${p.materialCode}`.toLowerCase().includes(query.toLowerCase()));
  const submit = async (e) => {
    e.preventDefault();

    const shelfLifeDays = Number(form.shelfLifeDays);

    if (!Number.isInteger(shelfLifeDays) || shelfLifeDays < 1) {
      onError(
        new Error("Số ngày bảo quản phải là số nguyên lớn hơn hoặc bằng 1.")
      );
      return;
    }

    try {
      await api(editing ? `/api/products/${editing}` : "/api/products", {
        method: editing ? "PUT" : "POST",
        headers: {
          "Content-Type": "application/json"
        },
        body: JSON.stringify({
          ...form,
          shelfLifeDays
        })
      });

      setForm(empty);
      setEditing(null);
      setShow(false);

      await onRefresh();
      onSuccess("Đã lưu sản phẩm.");
    } catch (e) {
      onError(e);
    }
  };
  const edit = (p) => { setEditing(p._id); setForm({ materialCode:p.materialCode, name:p.name, unit:p.unit, category:p.category, shelfLifeDays:p.shelfLifeDays, enabled:p.enabled }); setShow(true); };
  const disable = async (p) => { if (!confirm(`Tắt tạo date cho ${p.name}?`)) return; try { await api(`/api/products/${p._id}`, { method:"DELETE" }); await onRefresh(); onSuccess("Đã tắt sản phẩm."); } catch(e) { onError(e); } };
  return <>
    <PageTitle title="Danh mục sản phẩm" desc="Khai báo mã vật tư và thời gian bảo quản tính từ lúc nhận hàng." action={<button className="btn primary" onClick={() => {setForm(empty);setEditing(null);setShow(true);}}><Plus size={17}/> Thêm sản phẩm</button>}/>
    {show && <section className="panel form-panel"><div className="panel-heading"><div><h2>{editing ? "Cập nhật sản phẩm" : "Thêm sản phẩm mới"}</h2><p>Hạn bảo quản được nhập theo số ngày nguyên, ví dụ 1, 2 hoặc 3 ngày.</p></div><button className="icon-btn" onClick={() => setShow(false)}><X/></button></div>
      <form onSubmit={submit}><div className="field-grid three"><label>Mã vật tư *<input required value={form.materialCode} onChange={e=>setForm({...form,materialCode:e.target.value})}/></label><label>Tên sản phẩm *<input required value={form.name} onChange={e=>setForm({...form,name:e.target.value})}/></label><label>Đơn vị<input value={form.unit} onChange={e=>setForm({...form,unit:e.target.value})}/></label><label>Nhóm sản phẩm<input value={form.category} onChange={e=>setForm({...form,category:e.target.value})}/></label>
      <label>
        Số ngày bảo quản *
        <input
          required
          type="number"
          min="1"
          step="1"
          value={form.shelfLifeDays}
          onChange={e =>
            setForm({
              ...form,
              shelfLifeDays: e.target.value
            })
          }
        />
      </label>
<label className="check-label"><input type="checkbox" checked={form.enabled} onChange={e=>setForm({...form,enabled:e.target.checked})}/> Bật tạo date</label></div><div className="actions-row"><button type="button" className="btn secondary" onClick={()=>setShow(false)}>Hủy</button><button className="btn primary"><Save size={16}/> Lưu sản phẩm</button></div></form>
    </section>}
    <section className="panel"><div className="toolbar"><div className="searchbox"><Search size={16}/><input placeholder="Tìm theo tên hoặc mã vật tư..." value={query} onChange={e=>setQuery(e.target.value)}/></div><span className="small-muted">{products.length} sản phẩm</span></div>
      {list.length ? <div className="table-wrap"><table><thead><tr><th>Mã vật tư</th><th>Tên sản phẩm</th><th>Nhóm</th><th>Đơn vị</th><th>Hạn bảo quản</th><th>Trạng thái</th><th></th></tr></thead><tbody>{list.map(p=><tr key={p._id}><td className="mono">{p.materialCode}</td><td><b>{p.name}</b></td><td>{p.category || "—"}</td><td>{p.unit || "—"}</td><td>{p.shelfLifeDays} ngày</td><td><span className={`pill ${p.enabled?"green":"gray"}`}>{p.enabled?"Đang bật":"Đã tắt"}</span></td><td><div className="row-actions"><button className="icon-btn" title="Sửa" onClick={()=>edit(p)}><Pencil size={16}/></button><button className="icon-btn danger-icon" title="Tắt" onClick={()=>disable(p)}><Trash2 size={16}/></button></div></td></tr>)}</tbody></table></div> : <Empty text="Chưa có sản phẩm trong danh mục."/>}
    </section>
  </>;
}

function EmployeesPage({ employees, onRefresh, onError, onSuccess }) {
  const [name,setName]=useState(""); const [code,setCode]=useState("");
  const add=async(e)=>{e.preventDefault();try{await api("/api/employees",{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({name,employeeCode:code})});setName("");setCode("");await onRefresh();onSuccess("Đã thêm nhân viên.");}catch(e){onError(e);}};
  const toggle=async(emp)=>{try{await api(`/api/employees/${emp._id}`,{method:"PUT",headers:{"Content-Type":"application/json"},body:JSON.stringify({...emp,isActive:!emp.isActive})});await onRefresh();}catch(e){onError(e);}};
  return <>
    <PageTitle title="Quản lý nhân viên" desc="Danh sách người thực hiện được chọn khi tạo phiếu date."/>
    <section className="panel"><h2>Thêm nhân viên</h2><form className="inline-form" onSubmit={add}><label>Họ tên *<input required value={name} onChange={e=>setName(e.target.value)} placeholder="Nguyễn Văn A"/></label><label>Mã nhân viên<input value={code} onChange={e=>setCode(e.target.value)} placeholder="NV001"/></label><button className="btn primary"><Plus size={16}/> Thêm</button></form></section>
    <section className="panel"><div className="panel-heading"><div><h2>Danh sách nhân viên</h2><p>{employees.length} nhân viên</p></div></div>{employees.length?<div className="table-wrap"><table><thead><tr><th>Họ tên</th><th>Mã nhân viên</th><th>Trạng thái</th><th></th></tr></thead><tbody>{employees.map(e=><tr key={e._id}><td><b>{e.name}</b></td><td>{e.employeeCode||"—"}</td><td><span className={`pill ${e.isActive?"green":"gray"}`}>{e.isActive?"Đang hoạt động":"Đã ngưng"}</span></td><td><button className="text-btn" onClick={()=>toggle(e)}>{e.isActive?"Ngưng hoạt động":"Kích hoạt"}</button></td></tr>)}</tbody></table></div>:<Empty text="Chưa có nhân viên. Hãy thêm ít nhất một người."/>}</section>
  </>;
}

function HistoryPage({ batches, onOpen }) {
  return <><PageTitle title="Lịch sử date" desc="Tra cứu các lần import, xem lại và in lại phiếu date."/><section className="panel">{batches.length?<div className="table-wrap"><table><thead><tr><th>Ngày tạo</th><th>File Excel</th><th>Ngày giờ nhận hàng</th><th>Người thực hiện</th><th>Sản phẩm</th><th>Số tem</th><th></th></tr></thead><tbody>{batches.map(b=><tr key={b._id}><td>{fmt(b.createdAt)}</td><td>{b.fileName||"—"}</td><td>{fmt(b.receivedAt)}</td><td>{b.performedBy?.name||"—"}</td><td>{b.totalProducts}</td><td>{b.totalLabels}</td><td><button className="text-btn" onClick={()=>onOpen(b._id)}>Xem / in lại</button></td></tr>)}</tbody></table></div>:<Empty text="Chưa có lịch sử date."/>}</section></>;
}

function PrintPage({ batch, labels, onBack }) {
  const cards = labels.flatMap(label => Array.from({ length: label.printQuantity }, (_, i) => ({ ...label, copy: i + 1 })));
  return <>
    <div className="no-print"><PageTitle title="Xem trước & in date" desc="Kiểm tra các phiếu trước khi in trên giấy A4." action={<div className="button-group"><button className="btn secondary" onClick={onBack}>Quay lại</button><button className="btn primary" onClick={() => window.print()}><Printer size={17}/> In / lưu PDF</button></div>}/></div>
    <div className="print-summary no-print"><div><b>{batch?.fileName || "Phiếu date"}</b><span>Nhận hàng: {fmt(batch?.receivedAt)} • Người thực hiện: {batch?.performedBy?.name || labels[0]?.performedByName}</span></div><span>{cards.length} tem</span></div>
    <div className="print-sheet">
      {cards.map((l,i)=><article className="date-card" key={`${l._id}-${i}`}>
        <div className="date-row expiry"><b>1. TÊN SP:</b><span>{l.productName}</span></div>
        <div className="date-row"><b>2. NSX / NGÀY NHẬP:</b><span>{fmtDate(l.receivedAt)}</span><b>GIỜ:</b><span>{fmtTime(l.receivedAt)}</span></div>
        <div className="date-row"><b>3. NGÀY RÃ ĐÔNG:</b><span></span><b>GIỜ:</b><span></span></div>
        <div className="date-row"><b>4. NGÀY MỞ BAO:</b><span></span><b>GIỜ:</b><span></span></div>
        <div className="date-row"><b>5. NGÀY SC/CB:</b><span></span><b>GIỜ:</b><span></span></div>
        <div className="date-row"><b>6. NGÀY SANG CHIẾT:</b><span></span><b>GIỜ:</b><span></span></div>
        <div className="date-row expiry"><b>7. NGÀY HẾT HẠN:</b><span>{fmtDate(l.expiryAt)}</span><b>GIỜ:</b><span>{fmtTime(l.expiryAt)}</span></div>
        <div className="date-row performer"><b>8. THỰC HIỆN:</b><span>{l.performedByName}</span></div>
      </article>)}
    </div>
  </>;
}
function fmtDate(v){return v?new Date(v).toLocaleDateString("vi-VN"):"";}
function fmtTime(v){return v?new Date(v).toLocaleTimeString("vi-VN",{hour:"2-digit",minute:"2-digit",hour12:false}):"";}
function Empty({text}) { return <div className="empty"><div><FileSpreadsheet size={26}/></div>{text}</div>; }

export default App;
