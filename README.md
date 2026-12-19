# Bản đồ học dự án CarShowroom

Mở `MO-BAN-DO.bat` trên Windows để vào bản đồ trong trình duyệt mặc định. Trên hệ khác, mở `index.html`. Bản đồ chạy offline và không cần Node, Maven, SQL Server hay tài khoản.

| Tài liệu | Dùng để |
|---|---|
| [Bản đồ tương tác](index.html) | Tra tính năng, route, API, tệp và xem phân bố dòng mã |
| [500 câu ôn tập](index.html#on-tap) | Tự kiểm tra Java, API và SQL theo từng thành viên |
| [Luồng xương sống](LUONG-XUONG-SONG.md) | Đọc sơ đồ chi tiết trên GitHub và theo dõi từng nhánh xử lý |
| [Bản Word](Ban-do-du-an-CarShowroom.docx) | Đọc, tìm kiếm hoặc in bản tham khảo |

## Ôn tập code lõi

Mở **500 câu ôn tập** hoặc chọn **Học theo tên** rồi nhấn **Ôn 100 câu**. Mỗi người có 10 chủ đề. Từng nhóm gồm 8 tình huống đọc Java, 1 câu về hợp đồng HTTP và 1 câu lần theo đường gọi xuống SQL.

| Người học | Nội dung chính |
|---|---|
| Ngọc Anh | Tìm kiếm, cache, biến thể, giá, voucher, flash sale, đánh giá, nhập CSV, ảnh và bộ sưu tập |
| Mạnh | Giỏ hàng, checkout, combo, chuyển phương thức thanh toán, VNPay, MoMo, vận hành và đổi trả |
| Nam | Kho, nhập hàng, đấu giá, đặt trần, chốt phiên, POS, ca làm và công nợ |
| Minh | Đăng nhập, khôi phục tài khoản, phiên, địa chỉ, quyền, hồ sơ nhân viên, phiếu hỗ trợ, bot và chat |
| Thịnh | Tạp chí, bình luận, garage, trao đổi xe, RC, lịch xưởng, nhiệm vụ và điểm thưởng |

1. Chọn tên, lọc chủ đề hoặc nhập số câu từ 1 đến 100. Ô tìm kiếm cũng nhận tên hàm, endpoint, bảng, từ khóa có dấu hoặc không dấu.
2. Tự giải thích cách xử lý rồi bấm **Xem đáp án**. Các câu có đường dẫn và số dòng để đối chiếu trực tiếp trong mã. Nút **Sơ đồ 3D của chủ đề** mở luồng liên quan và có đường quay lại.
3. Tự đánh dấu **Cần ôn** hoặc **Đã nhớ**. Bộ lọc **Chưa học** liệt kê câu chưa đánh dấu. Tiến độ thuộc từng người trên trình duyệt và địa chỉ trang hiện tại, không đồng bộ giữa các máy. Nội dung nháp chỉ ở trong bộ nhớ đến khi tải lại trang.

## Học bằng code 3D

Bản đọc từ CarShowroom-copy tại `daa9fa9` có 91 màn hình, 381 khai báo API, 11 hàm chạy theo lịch và 77 bảng SQL. Các liên kết, bài đọc và mô hình 3D được đóng gói trong [index.html](index.html#hoc-code), dùng được khi ngắt mạng.

1. Chọn **Đặt hàng**. Bấm từng khối hoặc **Tự chạy**. Kéo để xoay góc nhìn. Phím Tab rồi Enter cũng chọn được khối.
2. Xem **Đọc code theo dòng** để theo dõi cách Vue ghép body, Java đọc CheckoutReq và OrderService tạo OrderItem. Chọn **Nhánh cần theo dõi** để chuyển từ lưu đơn sang khóa sản phẩm hoặc cập nhật biến thể.
3. Trong **Thao tác và API**, đổi từ `POST /api/orders` sang `POST /api/public/checkout`. So sánh tham số user, yêu cầu COD và dữ liệu trả về.
4. Tìm `OrderRepo.save`, `JournalArticle`, `staff_attendance` hoặc tên thành viên không dấu. Khi chọn nguồn **Bảng SQL**, mở **Ánh xạ dữ liệu** để tra khóa ngoại và tìm ngược các API qua repository.
5. Để thực hành, dùng **Sao chép** rồi dán đường dẫn kèm dòng vào Ctrl+P trong VS Code. Để mở trực tiếp, nhập thư mục gốc trong **Thiết lập đường dẫn mã nguồn**. Trình duyệt có thể yêu cầu xác nhận mở VS Code.

### Cách hiểu sơ đồ

Mỗi nhánh theo đường tham chiếu ngắn nhất tìm được từ handler đến hàm đích. Cây lời gọi liệt kê các hàm nội bộ nhận diện được và vị trí gọi đầu tiên của từng hàm trong cùng phương thức. Chọn nhánh khác để xem phần còn lại. Đường nối từ entity đến bảng là ánh xạ dữ liệu. Tên thuộc tính khớp tên cột theo quy ước JPA được ghi cạnh kiểu SQL. Phương thức kế thừa như save dẫn đến dòng khai báo interface repository.

Đây là phân tích tĩnh trên mã nguồn. Việc ghép URL, hàm quá tải, nhánh điều kiện, cache, callback và các sự kiện động cần đối chiếu khi chạy ứng dụng. Một chỗ gọi Axios có thể liên kết tới nhiều URL. Màn hình có component con sẽ ghi rõ tệp trực tiếp gửi yêu cầu. Các ví dụ trong phần học không gọi API hay ghi dữ liệu.

## Học theo một lát cắt

1. Xem **Quy mô mã nguồn** để phân biệt frontend, backend, kiểm thử và SQL lịch sử.
2. Mở **Vòng đời đơn hàng** và theo một thao tác từ Vue qua Axios, HTTP, controller, service, repository và SQL Server.
3. Lặp lại với **Xác nhận tiền về**, **Đấu giá** hoặc **Báo ARES** để thấy giao dịch, tác vụ nền và luồng quản trị.
4. Dùng ô tìm kiếm để lần theo đường dẫn và tên hàm. Đường dẫn mã tính từ thư mục gốc CarShowroom.

## Học theo thành viên

Mở mục **Học theo tên** rồi chọn tên để xem thứ tự học, bài thực hành, người cần phối hợp và **tất cả sơ đồ liên quan**. Sơ đồ đầu tiên mở sẵn, các sơ đồ còn lại mở ngay bên dưới. Các luồng xương sống có ảnh phân nhánh mở được offline và có thể bấm để phóng to. Có thể nhập đúng tên ngay trong bảng hoặc chọn tên ở bộ lọc. Bật **Kèm API và tệp liên quan** khi cần mở rộng từ màn hình sang mã dùng chung.

| Thành viên | Phần phụ trách | Điểm vào |
|---|---|---:|
| Ngọc Anh | Nhóm trưởng, danh mục, giao diện, ưu đãi và ghép demo | 22 |
| Mạnh | Giỏ hàng, đơn hàng và thanh toán | 16 |
| Nam | Kho, POS, chấm công, báo cáo và đấu giá | 16 |
| Minh | Tài khoản, phân quyền, bot và hỗ trợ | 19 |
| Thịnh | Báo ARES, cộng đồng và dịch vụ RC | 18 |

Số lượng tính theo màn hình. Các đường dẫn chuyển hướng nằm ở nhóm tra cứu riêng. API, controller và thành phần dùng chung có thể liên quan đến nhiều thành viên.

Khi mở tệp trực tiếp, đường dẫn mặc định giả định cấu trúc thư mục CarShowroom/carshowroom-learning-map nằm cạnh dự án CarShowroom-copy trong cùng thư mục cha. Có thể thay đổi trong mục thiết lập. Mã ứng dụng đầy đủ nằm trong dự án nguồn.

## Cập nhật bản đồ

Cần Git và Python 3.10 trở lên trên máy có bản mã nguồn tương thích. Chạy tại thư mục bản đồ.

```powershell
python build_learning_map.py --source D:/backup/CarShowroom-copy
python -m unittest -v test_code_map
```

- `code_map.py` đọc router, Vue, Java, JPA, schema và nhãn trong `scripts/build_project_map.py` của dự án nguồn. Trình tạo chỉ ghi index.html vào thư mục bản đồ.
- `code_checkpoints.py` tra dòng cho các đoạn mã minh họa. Nếu mã nguồn đổi, đối chiếu lại đoạn tương ứng trước khi dựng.
- `code_guides.js` chứa bài giải thích theo URL, ví dụ và câu hỏi thực hành.
- `code_ui.py` nhúng phần giao diện từ `code_view.html`, `code_view.css` và `code_view.js`.
- `questions.txt` chứa 400 tình huống có đáp án. Dòng tiêu đề ghi người học, chủ đề, handler và điểm đến. Mỗi mốc tham chiếu có dạng `Lớp:dòng~mã_kiểm_tra`, mặc định là lớp controller của chủ đề.
- `question_bank.py` đối chiếu từng dòng bằng `marker()`. Nếu mã đổi vị trí, chương trình chỉ tự nhận lại khi tìm thấy một dòng khớp duy nhất. Khi nội dung thay đổi, cần đọc lại và cập nhật câu hỏi, đáp án cùng mã kiểm tra. Mỗi chủ đề có thêm hai câu được dựng từ handler và quan hệ repository thực tế.
- `quiz.html`, `quiz.css`, `quiz.js` dựng phần ôn tập ngoại tuyến.
- `learning_teams.py` phân công màn hình cho từng người.

Bản Word và các sơ đồ PNG là tài liệu riêng tại thời điểm xuất. Trình tạo HTML không sửa các tệp này.
