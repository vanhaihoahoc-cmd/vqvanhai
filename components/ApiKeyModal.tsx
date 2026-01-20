
import React from 'react';
import { Key } from 'lucide-react';

interface ApiKeyModalProps {
  onKeySelected: () => void;
}

const ApiKeyModal: React.FC<ApiKeyModalProps> = ({ onKeySelected }) => {
  const handleSelectKey = async () => {
    if ((window as any).aistudio?.openSelectKey) {
      await (window as any).aistudio.openSelectKey();
      // Giả định thành công để người dùng có thể tiếp tục
      onKeySelected();
    } else {
      // Fallback cho môi trường test/local
      onKeySelected();
    }
  };

  return (
    <div className="fixed inset-0 z-[200] flex items-center justify-center bg-black/90 backdrop-blur-lg">
      <div className="bg-white rounded-[2.5rem] w-full max-w-sm p-10 text-center shadow-[0_20px_50px_rgba(0,0,0,0.3)] animate-in zoom-in-95 duration-300">
        <div className="w-16 h-16 bg-blue-50 rounded-2xl flex items-center justify-center mx-auto mb-6">
          <Key className="text-blue-600 w-8 h-8" />
        </div>
        
        <h2 className="text-2xl font-black text-gray-900 mb-8 uppercase tracking-tighter">Cấu hình API Key</h2>
        
        <button 
          onClick={handleSelectKey}
          className="w-full py-5 bg-blue-600 hover:bg-blue-700 text-white font-black rounded-2xl transition-all active:scale-95 shadow-xl shadow-blue-500/20 uppercase tracking-widest"
        >
          MỞ Ô NHẬP KEY
        </button>

        <p className="mt-8 text-[10px] text-gray-400 font-black uppercase tracking-[0.2em]">
          Yêu cầu để sử dụng tính năng AI
        </p>
      </div>
    </div>
  );
};

export default ApiKeyModal;
