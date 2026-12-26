import { BrowserRouter, Navigate, Route, Routes } from "react-router-dom";
import MainLayout from "../layouts/MainLayout";
import Home from "../pages/Home/Home";
import Crux from "../pages/Crux/Crux";
import Quiz from "../pages/Quiz/Quiz";
import Result from "../pages/Result/Result";
import About from "../pages/About/About";
import Contact from "../pages/Contact/Contact";
import Login from "../pages/Login/Login";
import Signup from "../pages/Signup/Signup";
import Dashboard from "../pages/Dashboard/Dashboard";
import NotFound from "../pages/NotFound/NotFound";
import ThinkingLab from "../pages/ThinkingLab/ThinkingLab";
import Interviews from "../pages/Interviews/Interviews";

function AppRoutes() {
  return (
    <BrowserRouter>
      <Routes>
        <Route element={<MainLayout />}>
          <Route path="/" element={<Home />} />
          <Route path="/crux" element={<Crux />} />
          <Route path="/questions" element={<Navigate to="/crux" replace />} />
          <Route path="/quiz" element={<Quiz />} />
          <Route path="/thinking-lab" element={<ThinkingLab />} />
          <Route path="/thinking-lab/:slug" element={<ThinkingLab />} />
          <Route path="/interviews" element={<Interviews />} />
          <Route path="/interviews/:interviewId" element={<Interviews />} />
          <Route path="/result" element={<Result />} />
          <Route path="/about" element={<About />} />
          <Route path="/contact" element={<Contact />} />
          <Route path="/login" element={<Login />} />
          <Route path="/signup" element={<Signup />} />
          <Route path="/dashboard" element={<Dashboard />} />
          <Route path="*" element={<NotFound />} />
        </Route>
      </Routes>
    </BrowserRouter>
  );
}

export default AppRoutes;
