"""Short, source-checked reading exercises. Only these specific lines are quoted."""
CHECKPOINTS = {
    'POST /api/orders': [
        ('Checkout.vue','const body = { ...f','Ghép địa chỉ, mã ưu đãi và lựa chọn điểm vào body.'),
        ('Checkout.vue','items: items()','items() tạo danh sách dòng hàng để Java đọc thành ItemReq.'),
        ('OrderController','service.place(Current.user(), r)','Chuyển tài khoản và đối tượng đã đọc từ JSON vào dịch vụ.'),
        ('OrderService','products.findByIdForUpdate(it.productId()', 'Đọc có khóa từng sản phẩm theo productId.'),
        ('OrderService','oi.order = o; oi.productId', 'Gắn dòng hàng với đơn và ghi lại thông tin sản phẩm tại thời điểm mua.'),
        ('OrderService','v.stock -= it.quantity()', 'Nếu có biến thể, giảm tồn ở biến thể đã chọn.'),
        ('OrderService','p.stock -= it.quantity()', 'Nếu bán theo sản phẩm, trừ tồn trực tiếp tại sản phẩm.'),
        ('OrderService','o.items.add(oi)', 'Đưa dòng đã tính giá vào danh sách của đơn.'),
        ('OrderService','o.total = afterDiscount', 'Cộng phí giao hàng và phụ phí sau giảm giá, trước khi áp dụng số dư.'),
        ('OrderService','CustomerOrder saved = orders.save(o)', 'Lưu đơn qua OrderRepo.'),
        ('CustomerOrder','public List<OrderItem> items', 'Đọc thêm @OneToMany ở dòng trên để hiểu vì sao có cả order_item.'),
        ('Checkout.vue','placed.value = data','Nhận kết quả từ máy chủ.'),
        ('Checkout.vue','cart.clearCheckout()', 'Dọn các dòng vừa thanh toán khỏi giỏ.'),
    ],
    'POST /api/public/checkout': [
        ('ShopPlusController','if (r.paymentMethod() != Enums.PaymentMethod.COD)', 'Chặn phương thức khác COD đối với khách.'),
        ('ShopPlusController','orderService.place(null, new OrderService.CheckoutReq','Tạo yêu cầu dành cho khách với user bằng null.'),
        ('ShopPlusController','return Map.of("code", o.code','Chỉ chọn các trường cần trả về cho khách.')
    ],
    'POST /api/auth/login': [
        ('Login.vue','await auth.login(', 'Giao diện chuyển dữ liệu cho store.'),
        ('auth.js',"api.post('/auth/login'", 'Gửi các trường mà LoginReq sẽ nhận.'),
        ('AuthController','users.findByEmailIgnoreCase(r.email().trim())','Tìm tài khoản theo email.'),
        ('AuthController','if (u.locked)', 'Từ chối tài khoản đang bị khóa.'),
        ('AuthController','return Map.of("totpRequired", true)', 'Khi bật xác thực hai bước, yêu cầu mã trước khi cấp phiên.'),
        ('auth.js','this.setSession(data.token, data.user)', 'Store nhận kết quả khi thông tin đã hợp lệ.')
    ],
    'GET /api/products/{id}': [
        ('CatalogController','return cached("products:detail:', 'Đọc bộ nhớ đệm trước khi truy vấn.'),
        ('CatalogController','Product p = products.findById(id).filter', 'Lọc sản phẩm còn hoạt động.'),
        ('CatalogController','m.put("variants"', 'Gắn danh sách biến thể vào kết quả.'),
        ('ProductDetail.vue','p.value = data.product;', 'Gán từng phần phản hồi vào trạng thái Vue.')
    ],
    'POST /api/auctions/{id}/bids': [
        ('AuctionController','service.placeBid(id, Current.user(), r.amount())','Đưa id phiên, tài khoản và số tiền vào dịch vụ.'),
        ('AuctionService','if (amount < a.getNextMinBid())','So sánh với mức tối thiểu trước khi chấp nhận.'),
        ('AuctionService','Bid saved = recordBid(', 'Tạo bản ghi Bid cho lần đặt này.'),
        ('AuctionService','a.currentPrice = amount;', 'Cập nhật giá hiện tại và số lượt đặt.'),
        ('AuctionService','return bids.save(b)', 'Ghi lượt đặt giá.'),
        ('AuctionService','resolveProxies(a);', 'Xử lý các lệnh tự động có thể thay đổi kết quả.')
    ],
    'POST /api/admin/journal': [
        ('AdminJournal.vue','const payload = { ...form.value','Chuẩn hóa số báo trước khi gửi.'),
        ('AdminJournal.vue',"else await api.post('/admin/journal'", 'Không có id nên tạo mới.'),
        ('JournalController','applyReq(a, r);','Chuyển các trường ArticleReq sang JournalArticle.'),
        ('JournalController','a.published = r.published()', 'Để lưu nháp, truyền rõ published bằng false.'),
        ('JournalController','a.slug = uniqueSlug(r.slug() != null','Tạo slug duy nhất cho đường dẫn bài báo.'),
        ('JournalController','return toDto(articles.save(a), false);','Lưu rồi chuyển sang định dạng phản hồi.'),
        ('AdminJournal.vue','await load()', 'Tải lại bảng sau khi lưu.')
    ],
    'GET /api/payment/vnpay/ipn': [
        ('PaymentController','if (!vnPay.verify(p)) return rsp','Xác thực dữ liệu do VNPay gửi.'),
        ('PaymentController','amount = Long.parseLong(p.getOrDefault("vnp_Amount"', 'Quy đổi số tiền trước khi đối chiếu.'),
        ('PaymentController','confirm.applyGateway("VNPAY"', 'Chuyển giao dịch hợp lệ sang dịch vụ xác nhận.'),
        ('PaymentConfirmationService','txs.findByProviderAndExternalId(', 'Kiểm tra mã giao dịch đã được ghi hay chưa.'),
        ('PaymentConfirmationService','txs.saveAndFlush(tx)', 'Ghi nhận giao dịch và đồng bộ xuống cơ sở dữ liệu.')
    ],
    'POST /api/admin/pos/orders': [
        ('AdminPos.vue',"api.post('/admin/pos/orders'", 'Gửi dữ liệu bán tại quầy.'),
        ('PosController','OrderItem oi = new OrderItem()', 'Tạo từng dòng hàng.'),
        ('PosController','orders.save(o);','Lưu đơn tại quầy.'),
        ('PosController','res.put("items"', 'Đóng gói các dòng hàng cho hóa đơn.')
    ],
    'POST /api/admin/hr/me/check-in': [
        ('AttendancePayrollController','return hrService.checkIn(', 'Chuyển thông tin ca và người dùng cho dịch vụ.'),
        ('AttendancePayrollService','if (activeShift(u.id).isPresent())','Kiểm tra nhân viên có ca đang mở hay chưa.'),
        ('AttendancePayrollService','att.checkInAt = now;', 'Ghi thời điểm vào ca.'),
        ('AttendancePayrollService','return attendanceRepo.save(att)', 'Lưu bản ghi và trả cho giao diện.')
    ],
    'POST /api/admin/bots/outbox/{id}/retry': [
        ('BotHubController','return dispatcher.retryJob(id);', 'Chuyển id của lần gửi cho bộ điều phối.'),
        ('OmnichannelDispatcher','BotOutboxJob job = outbox.findById(id)', 'Tra công việc theo khóa chính.'),
        ('OmnichannelDispatcher','boolean ok = attemptOutboxJob(job)', 'Thử gửi lại rồi trả kết quả.')
    ]
}


def checkpoints(root, graph):
    paths = {name:row['file'] for name,row in graph['classes'].items()}
    paths.update({file.split('/')[-1]:file for file in graph['front']})
    cache = {}
    def resolve(name, phrase, explanation):
        file = paths[name]
        if file not in cache:
            cache[file] = (root / file).read_text(encoding='utf-8-sig').splitlines()
        for n,raw in enumerate(cache[file],1):
            if phrase in raw:
                sample=raw.strip()
                return [file,n,explanation,sample[:175]+('…' if len(sample)>175 else '')]
        raise ValueError(f'Missing checkpoint {file}: {phrase}')
    return {name:[resolve(*p) for p in rows] for name,rows in CHECKPOINTS.items()}
