import { useEffect } from "react";

// Khung chat trên điện thoại (< 640px) chiếm cả màn hình. Hook này lo 2 việc mà CSS không làm được:
// - Bàn phím ảo bật lên: iPhone KHÔNG thu nhỏ trang mà đè bàn phím lên trên, che mất ô nhập.
//   visualViewport cho biết phần màn hình còn thấy được, nên đặt khung đúng bằng phần đó.
// - Khoá cuộn trang phía sau, để vuốt trong khung chat không làm trang bên dưới chạy theo.
// Màn rộng hơn: không đụng gì, khung là cửa sổ nhỏ theo class CSS.
export function useMobileChatPanel(open, panelRef, listRef) {
  useEffect(() => {
    const panel = panelRef.current;
    if (!open || !panel) {
      return;
    }
    const viewport = window.visualViewport;
    const mobile = window.matchMedia("(max-width: 639px)");
    const page = document.documentElement;

    function clearStyles() {
      panel.style.top = "";
      panel.style.height = "";
      page.style.overflow = "";
    }

    function update() {
      if (!mobile.matches) {
        clearStyles();
        return;
      }
      page.style.overflow = "hidden";
      // Đang phóng to bằng 2 ngón thì phần nhìn thấy cũng nhỏ lại, nhưng không phải do bàn phím
      if (!viewport || viewport.scale > 1.01) {
        return;
      }
      const list = listRef.current;
      let atBottom = false;
      if (list) {
        atBottom = list.scrollHeight - list.scrollTop - list.clientHeight < 40;
      }
      panel.style.top = viewport.offsetTop + "px";
      panel.style.height = viewport.height + "px";
      // Đang xem tin cuối thì giữ ở tin cuối khi khung co lại vì bàn phím
      if (list && atBottom) {
        list.scrollTop = list.scrollHeight;
      }
    }

    update();
    mobile.addEventListener("change", update);
    if (viewport) {
      viewport.addEventListener("resize", update);
      viewport.addEventListener("scroll", update);
    }
    return () => {
      mobile.removeEventListener("change", update);
      if (viewport) {
        viewport.removeEventListener("resize", update);
        viewport.removeEventListener("scroll", update);
      }
      clearStyles();
    };
  }, [open, panelRef, listRef]);
}
