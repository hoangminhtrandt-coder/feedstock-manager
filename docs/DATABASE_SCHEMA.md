# Thiết kế Cơ sở Dữ liệu (SQLite & Cloud Firestore)

## 1. Cloud Firestore Hierarchy (Strict UID Boundary)

Mỗi tài khoản Google (`uid`) có không gian dữ liệu cô lập hoàn toàn dưới `users/{uid}`:

```text
users/
  {uid}/
    profile/
      main                   # { uid, displayName, email, photoURL, createdAt, updatedAt }
    ingredients/
      {ingredientId}         # { id, ownerUid, name, unit, isActive, isDeleted, createdAt, updatedAt, version }
    proposals/
      {proposalId}           # { id, ownerUid, code, title, startDate, endDate, notes, createdByUid, createdByName, status, sharedWithUids, isDeleted, createdAt, updatedAt, version }
        items/
          {itemId}           # { id, proposalId, ownerUid, ingredientId, ingredientNameSnapshot, unitSnapshot, proposedQuantity, notes, sortOrder, createdAt, updatedAt }
        receipts/
          {receiptId}        # { id, proposalId, ownerUid, ingredientId, ingredientNameSnapshot, unitSnapshot, receiptDate, receivedAt, quantity, notes, createdByUid, createdByName, updatedByUid, isDeleted, createdAt, updatedAt, version }
```

### Quy ước dữ liệu & mở rộng tương lai
- **Số lượng (`proposedQuantity`, `quantity`)**: Lưu bằng kiểu số (`number`), hỗ trợ số thập phân (làm tròn an toàn 3 chữ số thập phân), không lưu chuỗi định dạng.
- **Ngày tháng**:
  - `startDate`, `endDate`, `receiptDate`: lưu chuỗi chuẩn `YYYY-MM-DD` theo múi giờ **Asia/Ho_Chi_Minh (UTC+7)**.
  - `createdAt`, `updatedAt`, `receivedAt`: lưu ISO-8601 UTC timestamp.
- **Bảo toàn lịch sử**: `items` và `receipts` lưu cả `ingredientId`, `ingredientNameSnapshot` và `unitSnapshot` tại thời điểm tạo để không bị sai lệch nếu danh mục đổi tên hoặc ngừng sử dụng.
- **Mở rộng chia sẻ nhiều tài khoản**: Trường `sharedWithUids?: string[]` đã được thiết kế sẵn trên `Proposal` để bổ sung Security Rules chia sẻ ở phiên bản sau.

---

## 2. Local SQLite Schema (`feedstock_manager.db`, Migration v1)

| Bảng | Mục đích | Cột chính |
|---|---|---|
| `schema_migrations` | Quản lý phiên bản migration | `version`, `name`, `applied_at` |
| `users_profile` | Hồ sơ người dùng đăng nhập | `uid`, `display_name`, `email`, `photo_url` |
| `ingredients` | Danh mục nguyên liệu (cục bộ) | `id`, `owner_uid`, `name`, `unit`, `is_active`, `is_deleted`, `sync_status`, `version` |
| `proposals` | Danh sách phiếu đề xuất | `id`, `owner_uid`, `code`, `title`, `start_date`, `end_date`, `status`, `shared_with_json`, `is_deleted`, `sync_status`, `version` |
| `proposal_items` | Các dòng nguyên liệu trong phiếu | `id`, `proposal_id`, `owner_uid`, `ingredient_id`, `ingredient_name_snapshot`, `unit_snapshot`, `proposed_quantity`, `notes`, `sort_order` |
| `receipts` | Lịch sử giao dịch nhập hàng | `id`, `proposal_id`, `owner_uid`, `ingredient_id`, `ingredient_name_snapshot`, `unit_snapshot`, `receipt_date`, `received_at`, `quantity`, `notes`, `created_by_uid`, `created_by_name`, `updated_by_uid`, `is_deleted`, `sync_status`, `version` |
| `sync_queue` | Hàng đợi đồng bộ offline | `id`, `owner_uid`, `entity_type`, `entity_id`, `parent_id`, `operation`, `payload_json`, `status` (`pending` \| `synced` \| `failed`), `retry_count`, `last_error`, `synced_at` |
| `sync_metadata` | Dấu thời gian đồng bộ gần nhất | `owner_uid`, `last_synced_at` |

### Cơ chế chống trùng & xử lý ngoại tuyến
1. Mọi bản ghi tạo UUIDv4 ổn định ở client trước khi lưu vào SQLite (`sync_status = 'pending'`).
2. `sync_queue` gom nhóm thay đổi theo `(owner_uid, entity_type, entity_id)` khi đang offline để tránh gửi thừa.
3. Chỉ đánh dấu `synced` và xóa trạng thái chờ sau khi Firestore `runTransaction` / `writeBatch` xác nhận thành công.
4. Khi mất mạng hoặc lỗi, bản ghi cục bộ không bao giờ bị xóa; người dùng có thể nhấn đồng bộ thủ công hoặc đợi mạng tự động kết nối lại.
