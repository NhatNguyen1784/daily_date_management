# Date Management – Sasin 254 Hoàng Diệu 2

Ứng dụng MVP quản lý danh mục sản phẩm, import phiếu đặt hàng Excel, tính hạn sử dụng theo số giờ kể từ thời điểm nhận hàng và in nhiều phiếu date trên giấy A4.

## 1. Yêu cầu
- Node.js 20 trở lên
- npm
- MongoDB 7 trở lên (có thể chạy bằng Docker)

## 2. Cài đặt
Mở terminal tại thư mục gốc dự án:

```bash
npm install
npm run install:all
```

Tạo file `server/.env` từ `server/.env.example`. Nếu MongoDB chạy local, giữ nguyên URI mẫu.

## 3. Chạy MongoDB
Nếu đã cài MongoDB local thì có thể bỏ qua. Nếu dùng Docker:

```bash
docker compose up -d
```

## 4. Chạy ứng dụng

Tại thư mục gốc:

```bash
npm run dev
```

Mở:
- Frontend: http://localhost:5173
- Backend health: http://localhost:5000/api/health

## 5. Thiết lập lần đầu
1. Vào **Nhân viên**, thêm ít nhất một nhân viên.
2. Vào **Danh mục sản phẩm**, thêm sản phẩm.
3. Dùng mã vật tư ở cột B trong Excel làm `Mã vật tư`.
4. Cấu hình `Số giờ bảo quản` theo quy định đã được nhà hàng phê duyệt (ví dụ 24, 48, 72).
5. Vào **Import & tạo date**, tải file Excel.
6. Chọn ngày giờ nhận hàng thực tế và người thực hiện.
7. Kiểm tra sản phẩm được nhận diện; nhập số tem muốn in cho từng sản phẩm.
8. Xác nhận tạo date, kiểm tra bản xem trước rồi chọn **In / lưu PDF**.

## 6. Cấu trúc Excel được hỗ trợ
- Sheet `Main` được ưu tiên; nếu không có sẽ đọc sheet đầu tiên.
- Cột B: Mã vật tư.
- Cột D: Tên vật tư.
- Cột O: Đơn vị tính.
- Cột Q: Số lượng.
- Chỉ lấy dòng có mã, tên và số lượng lớn hơn 0.
- Sản phẩm được đối chiếu bằng mã vật tư sau khi trim khoảng trắng và chuẩn hóa chữ hoa.

## 7. Cách tính hạn sử dụng
`expiryAt = receivedAt + shelfLifeHours`

Ví dụ: nhận hàng 09/12/2026 lúc 08:00, cấu hình 48 giờ → hết hạn 11/12/2026 lúc 08:00.

## 8. Lưu ý vận hành
- Đây là bản MVP nội bộ, chưa có đăng nhập/phân quyền. Chỉ triển khai trong máy/mạng nội bộ đáng tin cậy; không mở API ra Internet.
- Chưa tự động tạo danh mục sản phẩm từ Excel. Mã chưa có trong danh mục sẽ xuất hiện ở phần cảnh báo.
- Các trường rã đông, mở bao, sơ chế/chế biến và sang chiết được để trống theo phạm vi tự động hóa đã thống nhất.
- Trước khi in hàng loạt, hãy in thử một trang để căn chỉnh kích thước form và kiểm tra máy in.
- Hạn sử dụng phải được cấu hình theo quy định bảo quản đã được nhà hàng phê duyệt.
- Thời gian lưu trong MongoDB là timestamp; trình duyệt hiển thị theo múi giờ máy đang sử dụng.
