import { BrowserRouter, Route, Routes } from "react-router-dom";
import MainLayout from "../layouts/MainLayout";
import Landing from "../pages/Landing/Landing";
import Quiz from "../pages/Quiz/Quiz";
import Result from "../pages/Result/Result";
import About from "../pages/About/About";
import Contact from "../pages/Contact/Contact";
import NotFound from "../pages/NotFound/NotFound";

function AppRoutes(){
  return (
    <BrowserRouter>
        <Routes>
          <Route element={<MainLayout/>}>
          <Route path="/" element={<Landing/>}/>
          <Route path="/quiz" element={<Quiz/>}/>
          <Route path="/result" element={<Result/>}/>
          <Route path="/about" element={<About/>}/>
          <Route path="/contact" element={<Contact/>}/>
          <Route path="*" element={<NotFound/>}/>
          </Route>
        </Routes>
    </BrowserRouter>
  );
}

export default AppRoutes;
