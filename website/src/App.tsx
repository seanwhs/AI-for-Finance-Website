import { Navigate, Route, Routes } from "react-router-dom";
import { Layout, ScrollToTop } from "@/components/Layout";
import Home from "@/pages/Home";
import { BookReaderPage, BooksPage } from "@/pages/BookReader";
import { TutorialReaderPage, TutorialsPage } from "@/pages/TutorialReader";
import Game from "@/pages/Game";
import Library from "@/pages/Library";
import About from "@/pages/About";

export default function App() {
  return (
    <Layout>
      <ScrollToTop />
      <Routes>
        <Route path="/" element={<Home />} />
        <Route path="/books" element={<BooksPage />} />
        <Route path="/books/:bookId" element={<BookReaderPage />} />
        <Route path="/books/:bookId/:docId" element={<BookReaderPage />} />
        <Route path="/tutorials" element={<TutorialsPage />} />
        <Route path="/tutorials/:part" element={<TutorialReaderPage />} />
        <Route path="/game" element={<Game />} />
        <Route path="/library" element={<Library />} />
        <Route path="/about" element={<About />} />
        <Route path="*" element={<Navigate to="/" replace />} />
      </Routes>
    </Layout>
  );
}
