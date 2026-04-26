# Meta Ads Analytics — Phân tích quảng cáo Facebook / Instagram cùng Claude

Chat trực tiếp với Claude bằng tiếng Việt về hiệu suất quảng cáo Meta của bạn — không cần mở Ads Manager, không cần xuất CSV.

---

## Cách dùng

Mở Claude Code (hoặc Claude Desktop) rồi hỏi tự nhiên. Một vài ví dụ:

| Bạn hỏi | Claude làm gì |
|---|---|
| *"Tuần này quảng cáo thế nào?"* | Báo cáo hiệu suất 7 ngày qua, so với 7 ngày trước đó |
| *"Hôm qua chạy ra sao?"* | Tóm tắt hôm qua, cảnh báo nếu spend hoặc CTR/CPM bất thường |
| *"Phân tích chi tiết campaign Black Friday"* | Đào sâu một campaign — adset, ad, creative, đề xuất hành động |
| *"So sánh ad set A và ad set B"* | Bảng so sánh cạnh nhau, kèm chú ý mẫu nhỏ nếu cần |
| *"Ngân sách tháng này có đúng pace không?"* | MTD vs pace tuyến tính, dự báo cuối tháng |

Mẹo: gõ `/meta-ads-analytics` (rồi `Tab`) để xem menu các loại báo cáo có sẵn nếu bạn không biết bắt đầu từ đâu.

---

## Cài đặt lần đầu (cho IT / người triển khai)

### 1. Yêu cầu trên máy người dùng

- **Node.js ≥ 20** ([nodejs.org](https://nodejs.org))
- **Claude Code** (CLI) hoặc **Claude Desktop** đã cài và đăng nhập
- **Git** (để clone repo)

Kiểm tra nhanh:

```bash
node -v          # phải in ra v20.x.x trở lên
claude --version # phải chạy được
```

### 2. Tạo token Meta System User

Làm trong tài khoản **Business Manager** của khách hàng (cần quyền admin BM):

1. Mở [business.facebook.com](https://business.facebook.com) → chọn đúng Business Manager.
2. **Cài đặt doanh nghiệp** → **Người dùng** → **Người dùng hệ thống (System Users)** → **Thêm**.
3. Đặt tên (ví dụ `company-ads-reader`), vai trò **Admin**.
4. **Gán tài sản** → **Tài khoản quảng cáo** → chọn các tài khoản cần báo cáo → cấp quyền **Xem hiệu suất**.
5. Bấm **Tạo token mới** trên System User vừa tạo:
   - Chọn ứng dụng Meta của bạn (nếu chưa có, tạo một app dạng Business ở [developers.facebook.com](https://developers.facebook.com)).
   - Quyền (scope): chỉ chọn `ads_read`.
   - Hết hạn: **Không bao giờ**.
6. Copy chuỗi token và lưu cẩn thận — chỉ hiện một lần.

### 3. Clone repo và chạy setup

Trên máy người dùng:

```bash
git clone <URL-repo-nội-bộ> meta-ads-analytics
cd meta-ads-analytics
node scripts/setup.mjs
```

Khi được hỏi:

- **Paste the Meta System User token**: dán token vừa tạo ở bước 2.
- **Default ad account number**: chọn số thứ tự của tài khoản hay dùng nhất (hoặc gõ `none` để Claude hỏi mỗi lần).

Kịch bản setup sẽ tự động:

- Cài npm dependencies và build MCP server.
- Xác minh token bằng cách gọi Graph API.
- Liệt kê các tài khoản quảng cáo bạn có quyền truy cập.
- Đăng ký MCP server vào Claude Code (`~/.claude.json`) và Claude Desktop nếu có.
- Cài file SKILL vào `~/.claude/skills/meta-ads-analytics/`.
- Chạy smoke test gọi thử `list_ad_accounts`.

Nếu thấy `Cài đặt hoàn tất` ở cuối → đã xong.

### 4. Khởi động lại Claude

- **Claude Code**: thoát terminal đang mở (`/exit`) rồi chạy lại `claude`.
- **Claude Desktop**: thoát hẳn (Cmd+Q trên Mac, hoặc đóng từ system tray trên Windows) rồi mở lại.

Lý do: Claude chỉ nạp danh sách MCP server lúc khởi động, không nạp lại trong session đang chạy.

---

## Cập nhật phiên bản mới

```bash
cd meta-ads-analytics
git pull
node scripts/setup.mjs
```

Khi setup hỏi token, dán **đúng token cũ** (không cần tạo mới). Setup sẽ ghi đè cấu hình một cách an toàn — không tạo entry trùng lặp. Sau đó **khởi động lại Claude** như bước 4 ở trên.

---

## Gỡ bỏ

```bash
# 1. Bỏ đăng ký MCP server khỏi Claude Code
claude mcp remove meta-ads-analytics -s user

# 2. Xóa skill đã cài
rm -rf ~/.claude/skills/meta-ads-analytics

# 3. (Tùy chọn) Xóa thư mục dự án
rm -rf /đường/dẫn/tới/meta-ads-analytics
```

**Claude Desktop** (nếu đã cấu hình): mở file cấu hình bằng tay và xóa khối `meta-ads-analytics` trong `mcpServers`:

- macOS: `~/Library/Application Support/Claude/claude_desktop_config.json`
- Windows: `%APPDATA%\Claude\claude_desktop_config.json`
- Linux: `~/.config/Claude/claude_desktop_config.json`

Sau đó khởi động lại Claude.

---

## Khi gặp lỗi

| Tình huống | Cần làm |
|---|---|
| Claude báo *"Token không còn hợp lệ — vui lòng liên hệ IT để tạo lại."* | Token bị thu hồi hoặc System User mất quyền. Tạo lại token theo bước 2 phần *Cài đặt lần đầu*, rồi chạy lại `node scripts/setup.mjs`. |
| Claude báo *"Token không có quyền `ads_read` trên entity này."* | System User chưa được gán quyền trên tài khoản quảng cáo đó. Vào Business Manager → System User → Gán tài sản → thêm tài khoản còn thiếu. |
| Claude báo *"Meta đang giới hạn truy cập"* | Đợi 5–10 phút rồi hỏi lại. Đây là rate limit của Meta, server đã tự retry 3 lần. |
| Gõ `/meta-ads-analytics` nhưng không hiện menu | Chưa khởi động lại Claude sau khi setup. Thoát Claude và mở lại. |
| `claude mcp list` không thấy `meta-ads-analytics` | Setup chưa chạy thành công. Mở lại setup, kiểm tra log có dòng `✓ claude mcp add-json -s user meta-ads-analytics` không. |

---

## Riêng tư & bảo mật

- Dữ liệu quảng cáo được Claude đọc trực tiếp từ Meta Graph API bằng token của bạn — không qua bất kỳ máy chủ trung gian nào.
- Token chỉ lưu local trong cấu hình Claude trên máy người dùng (`~/.claude.json` hoặc file cấu hình Claude Desktop). Quyền truy cập file ở mức user-level.
- Token chỉ có quyền **đọc** (`ads_read`). Không thể tạo/sửa/xóa campaign hoặc thay đổi ngân sách qua skill này.
- Khi nhân viên nghỉ việc hoặc muốn thu hồi quyền, vào Business Manager → System User → **Xóa token** là cắt được toàn bộ truy cập, không cần đụng đến máy người dùng.
