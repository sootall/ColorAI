import React from 'react';
import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom';
import { ProjectProvider } from './context/ProjectContext';
import { Navbar } from './components/Navbar';
import { Home } from './views/Home';
import { Quest } from './views/Quest';
import { Studio } from './views/Studio';
import { Graph } from './views/Graph';
import { Projects } from './views/Projects';

export const App: React.FC = () => {
  return (
    <BrowserRouter>
      <ProjectProvider>
        <div className="min-h-screen bg-[#F8F7F4] text-[#1A1A18]">
          <Navbar />
          <Routes>
            <Route path="/" element={<Home />} />
            <Route path="/quest" element={<Quest />} />
            <Route path="/studio" element={<Studio />} />
            <Route path="/graph" element={<Graph />} />
            <Route path="/projects" element={<Projects />} />
            <Route path="*" element={<Navigate to="/" replace />} />
          </Routes>
        </div>
      </ProjectProvider>
    </BrowserRouter>
  );
};

export default App;
