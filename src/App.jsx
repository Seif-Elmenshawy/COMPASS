import { Route, Routes } from "react-router-dom";
import Home from "./pages/home/Home.jsx";
import Apply from "./pages/Apply/Apply.jsx"
import Portal from "./pages/portal/Portal.jsx";
import AdminDashboard from "./pages/Admin/Admin.jsx";

function App(){
  return (
    <Routes>
      <Route path="/" element={<Home />} />
      <Route path="/apply" element={<Apply />} />
      <Route path="/portal" element={<Portal />} />
      <Route path="/admin" element={<AdminDashboard />} />
    </Routes>
  )
}

export default App;