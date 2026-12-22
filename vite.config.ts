import { defineConfig, type Plugin } from "vite";
import react from "@vitejs/plugin-react";
import { viteSingleFile } from "vite-plugin-singlefile";

/** 설치형 웹앱 정보는 배포판에만 넣는다. */
const pwaTags: Plugin = {
  name: "pwa-tags",
  transformIndexHtml: () => [
    { tag: "link", attrs: { rel: "manifest", href: "./manifest.webmanifest" }, injectTo: "head" },
    { tag: "link", attrs: { rel: "icon", type: "image/png", href: "./icon-192.png" }, injectTo: "head" },
    { tag: "link", attrs: { rel: "apple-touch-icon", href: "./apple-touch-icon.png" }, injectTo: "head" },
    { tag: "meta", attrs: { name: "apple-mobile-web-app-title", content: "작업일지" }, injectTo: "head" },
  ],
};

// preview 모드는 미리보기 링크용으로 HTML 한 파일에 전부 담는다.
export default defineConfig(({ mode }) => ({
  base: "./", // 깃허브 페이지의 하위 주소에서도 열리게 한다
  plugins: [react(), mode === "preview" ? viteSingleFile() : pwaTags],
}));
