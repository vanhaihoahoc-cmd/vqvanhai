
import React, { useState, useRef, useEffect } from 'react';
import { Question, SpinSpeed } from '../types';
import { GoogleGenAI } from "@google/genai";
import { Trash2, FileText, CheckCircle2, UploadCloud, Cpu, X, Wand2, Info } from 'lucide-react';

interface SettingsModalProps {
  names: string[];
  questions: Question[];
  currentSpeed: SpinSpeed;
  onSave: (names: string[], questions: Question[], speed: SpinSpeed) => void;
  onClose: () => void;
}

const SettingsModal: React.FC<SettingsModalProps> = ({ names, questions, currentSpeed, onSave, onClose }) => {
  const [activeTab, setActiveTab] = useState<'students' | 'questions' | 'config'>('students');
  const [namesText, setNamesText] = useState(names.join('\n'));
  
  const [topic, setTopic] = useState('');
  const [currentQuestions, setCurrentQuestions] = useState<Question[]>(questions);
  const [attachedFile, setAttachedFile] = useState<{ data: string; mimeType: string; fileName: string; type: 'image' | 'text' | 'pdf' | 'other' } | null>(null);
  
  const [speed, setSpeed] = useState<SpinSpeed>(currentSpeed);
  const [isGenerating, setIsGenerating] = useState(false);
  const [progressMessage, setProgressMessage] = useState('');
  const fileInputRef = useRef<HTMLInputElement>(null);
  const previewRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (activeTab === 'questions' && (window as any).MathJax && previewRef.current) {
      setTimeout(() => {
        (window as any).MathJax.typesetPromise([previewRef.current]).catch((err: any) => console.log("MathJax Preview Error:", err));
      }, 100);
    }
  }, [currentQuestions, activeTab]);

  const extractJsonArray = (text: string): any[] => {
    let cleaned = text.trim();
    if (cleaned.includes('```')) {
      cleaned = cleaned.replace(/```(?:json)?/g, '').replace(/```/g, '').trim();
    }
    
    try {
      const parsed = JSON.parse(cleaned);
      if (Array.isArray(parsed)) return parsed;
      for (const key in parsed) {
        if (Array.isArray(parsed[key])) return parsed[key];
      }
    } catch (e) {
      const match = cleaned.match(/\[\s*\{[\s\S]*\}\s*\]/);
      if (match) {
        try { return JSON.parse(match[0]); } catch (e2) {}
      }
    }
    return [];
  };

  const sanitizeQuestionData = (data: any[]): Question[] => {
    return data.map(q => {
      const fixStr = (str: any) => {
        if (typeof str !== 'string') return String(str || "");
        return str
          .replace(/\$ce\{/g, '$\\ce{')
          .replace(/([^\\$])ce\{/g, '$1\\ce{')
          .replace(/^ce\{/g, '\\ce{');
      };

      let correctIdx = 0;
      if (typeof q.correct === 'number') correctIdx = q.correct;
      else if (typeof q.correct === 'string') correctIdx = parseInt(q.correct) || 0;

      return {
        q: fixStr(q.q || q.question || ""),
        options: Array.isArray(q.options) ? q.options.slice(0, 4).map(fixStr) : ["A", "B", "C", "D"],
        correct: Math.min(Math.max(correctIdx, 0), 3)
      };
    }).filter(q => q.q.trim().length > 0);
  };

  const handleAiGenerate = async () => {
    if (!attachedFile && !topic.trim()) {
      alert("⚠️ Vui lòng nhập chủ đề hoặc tải file lên!");
      return;
    }

    setIsGenerating(true);
    setProgressMessage(attachedFile ? "Đang quét TOÀN BỘ nội dung file..." : "Đang soạn câu hỏi theo chủ đề...");
    
    try {
      const ai = new GoogleGenAI({ apiKey: process.env.API_KEY as string });
      const parts: any[] = [];
      
      let prompt = "";

      if (attachedFile) {
        prompt = `BẠN LÀ MÁY QUÉT DỮ LIỆU CỦA VANHAI EDUCATION.
        NHIỆM VỤ: Trích xuất TOÀN BỘ (100%) các câu hỏi trắc nghiệm tìm thấy trong tài liệu này. Không bỏ sót bất kỳ câu nào.
        YÊU CẦU:
        1. TRÍCH XUẤT NGUYÊN VĂN: Không tóm tắt.
        2. ĐỊNH DẠNG HÓA HỌC: Bọc trong $\\ce{...}$.
        3. ĐỊNH DẠNG TOÁN HỌC: Bọc trong $...$.
        4. KẾT QUẢ: Chỉ trả về JSON mảng câu hỏi: [{"q": "...", "options": ["...", "...", "...", "..."], "correct": 0-3}].
        TUYỆT ĐỐI KHÔNG CÓ LỜI DẪN.`;
        
        if (attachedFile.type === 'text') {
          parts.push({ text: `${prompt}\n\nTÀI LIỆU:\n${attachedFile.data}` });
        } else {
          parts.push({ text: prompt });
          parts.push({
            inlineData: {
              data: attachedFile.data,
              mimeType: attachedFile.mimeType
            }
          });
        }
      } else {
        prompt = `NHIỆM VỤ: Tạo 15 câu hỏi trắc nghiệm TIẾNG VIỆT về CHỈ DUY NHẤT chủ đề: "${topic}".
        RÀNG BUỘC NGHIÊM NGẶT:
        1. CHỈ THUỘC CHỦ ĐỀ: Tuyệt đối không tạo câu hỏi ngoài chủ đề "${topic}".
        2. ĐỊNH DẠNG: 4 đáp án, 1 đáp án đúng. Công thức hóa học bọc $\\ce{...}$.
        3. KẾT QUẢ: Chỉ trả về JSON mảng: [{"q": "...", "options": ["A", "B", "C", "D"], "correct": 0-3}].`;
        parts.push({ text: prompt });
      }

      const response = await ai.models.generateContent({
        model: "gemini-3-pro-preview",
        contents: { parts: parts },
        config: { 
          responseMimeType: "application/json",
          temperature: attachedFile ? 0.05 : 0.4 
        }
      });

      const responseText = response.text || "";
      const rawArray = extractJsonArray(responseText);
      const sanitized = sanitizeQuestionData(rawArray);
      
      if (sanitized.length > 0) {
        if (attachedFile) {
          setCurrentQuestions(sanitized); 
        } else {
          setCurrentQuestions(prev => [...sanitized, ...prev].slice(0, 100));
        }
        setProgressMessage(`Hoàn tất! Đã nạp ${sanitized.length} câu.`);
      } else {
        throw new Error("Không thể tìm thấy hoặc tạo câu hỏi hợp lệ.");
      }

      setTimeout(() => {
        setIsGenerating(false);
        setAttachedFile(null);
        setTopic('');
      }, 1000);

    } catch (error: any) {
      console.error("AI Generation Error:", error);
      setIsGenerating(false);
      alert("❌ Lỗi xử lý: " + (error.message || "Vui lòng kiểm tra lại kết nối hoặc nội dung file."));
    }
  };

  const handleFileUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    if (file.size > 15 * 1024 * 1024) {
      alert("⚠️ File vượt quá giới hạn 15MB.");
      return;
    }

    const reader = new FileReader();
    const mimeType = file.type || 'application/octet-stream';
    
    reader.onload = (ev) => {
      const result = ev.target?.result as string;
      if (mimeType.includes('text') || file.name.endsWith('.txt')) {
        setAttachedFile({ data: result, mimeType: 'text/plain', fileName: file.name, type: 'text' });
      } else {
        const base64Data = result.split(',')[1];
        setAttachedFile({ 
          data: base64Data, 
          mimeType: mimeType === 'application/pdf' ? 'application/pdf' : (mimeType.startsWith('image/') ? mimeType : 'image/jpeg'), 
          fileName: file.name, 
          type: mimeType === 'application/pdf' ? 'pdf' : 'image' 
        });
      }
    };

    if (mimeType.includes('text') || file.name.endsWith('.txt')) {
      reader.readAsText(file);
    } else {
      reader.readAsDataURL(file);
    }
  };

  const handleSave = () => {
    const newNames = namesText.split('\n').map(n => n.trim()).filter(n => n !== '');
    if (newNames.length === 0) return alert("⚠️ Vui lòng nhập danh sách học sinh!");
    onSave(newNames, currentQuestions, speed);
    onClose();
  };

  return (
    <div className="fixed inset-0 z-[110] flex items-center justify-center bg-black/90 p-4 backdrop-blur-xl">
      <div className="bg-white rounded-[4rem] w-full max-w-3xl text-gray-800 shadow-[0_40px_120px_rgba(0,0,0,0.6)] flex flex-col max-h-[92vh] overflow-hidden border border-white/20 relative">
        {isGenerating && (
          <div className="absolute inset-0 z-[200] bg-white/98 flex flex-col items-center justify-center p-12 text-center animate-in fade-in duration-500">
            <div className="relative mb-10">
              <div className="w-28 h-28 border-[12px] border-blue-50 border-t-blue-600 rounded-full animate-spin shadow-inner"></div>
              <Cpu className="absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-[60%] text-blue-600 w-10 h-10 animate-pulse" />
            </div>
            <h2 className="text-4xl font-black text-blue-900 mb-4 uppercase tracking-tighter">VanHai Intelligence</h2>
            <div className="px-10 py-4 bg-blue-50 rounded-3xl shadow-sm border border-blue-100">
              <p className="text-blue-600 font-black text-lg tracking-wide italic animate-pulse">{progressMessage}</p>
            </div>
            <p className="mt-12 text-gray-400 text-[11px] font-black uppercase tracking-[0.4em]">Hệ thống AI đang xử lý dữ liệu thời gian thực...</p>
          </div>
        )}

        <div className="p-10 border-b flex justify-between items-center bg-gray-50/80 backdrop-blur-md">
          <div className="flex flex-col">
            <h2 className="text-3xl font-black text-blue-900 flex items-center gap-4">
              <Cpu className="text-blue-600 w-10 h-10" /> CÀI ĐẶT
            </h2>
            <p className="text-[11px] text-gray-400 font-black uppercase tracking-[0.2em] mt-2">Nền tảng giáo dục kỹ thuật số</p>
          </div>
          <button onClick={onClose} className="p-4 hover:bg-gray-200 rounded-full transition-all text-gray-400 hover:text-red-500 active:scale-90">
            <X size={36} />
          </button>
        </div>

        <div className="flex bg-gray-100 border-b p-2">
          {(['students', 'questions', 'config'] as const).map(tab => (
            <button
              key={tab}
              onClick={() => setActiveTab(tab)}
              className={`flex-1 py-5 text-[12px] font-black uppercase tracking-widest transition-all rounded-[1.5rem] ${
                activeTab === tab ? 'bg-white text-blue-600 shadow-xl scale-[1.02]' : 'text-gray-400 hover:text-gray-600'
              }`}
            >
              {tab === 'students' ? 'Học Sinh' : tab === 'questions' ? 'Ngân Hàng Đề' : 'Vòng Quay'}
            </button>
          ))}
        </div>

        <div className="p-10 flex-1 overflow-y-auto bg-white custom-scrollbar">
          {activeTab === 'students' && (
            <div className="space-y-6 animate-in slide-in-from-bottom-4 duration-400">
              <div className="flex items-center justify-between">
                <p className="text-[11px] font-black text-gray-400 uppercase tracking-widest">Sĩ số lớp học</p>
                <span className="text-xs bg-blue-600 text-white px-5 py-2 rounded-full font-black shadow-lg">{namesText.split('\n').filter(n => n.trim()).length} Thành viên</span>
              </div>
              <textarea
                value={namesText}
                onChange={(e) => setNamesText(e.target.value)}
                className="w-full h-[400px] p-10 border-2 border-gray-100 rounded-[3rem] focus:border-blue-500 outline-none text-2xl font-bold text-gray-700 bg-gray-50/50 shadow-inner resize-none transition-all placeholder:text-gray-200"
                placeholder="Nhập tên học sinh..."
              />
            </div>
          )}

          {activeTab === 'questions' && (activeTab === 'questions') && (
            <div className="space-y-10 animate-in slide-in-from-bottom-4 duration-400">
              <div className="space-y-4">
                <div className="flex items-center gap-3 text-blue-600">
                  <Wand2 size={20} />
                  <p className="text-[11px] font-black uppercase tracking-[0.2em]">Tạo đề thông minh</p>
                </div>
                <input
                  type="text"
                  value={topic}
                  onChange={(e) => setTopic(e.target.value)}
                  className="w-full p-8 border-2 border-blue-50 rounded-[2.5rem] focus:border-blue-500 outline-none font-black text-blue-900 bg-blue-50/20 text-2xl shadow-sm placeholder:text-blue-200 transition-all"
                  placeholder="Nhập chủ đề bài học..."
                />
              </div>

              <div className="space-y-4">
                <div className="flex items-center gap-3 text-indigo-600">
                  <FileText size={20} />
                  <p className="text-[11px] font-black uppercase tracking-[0.2em]">Số hóa tài liệu (100%)</p>
                </div>
                {attachedFile ? (
                  <div className="bg-gradient-to-br from-indigo-700 to-blue-800 text-white p-8 rounded-[3rem] flex items-center justify-between shadow-2xl animate-in zoom-in-95 duration-200 border-4 border-white/10">
                    <div className="flex items-center gap-6">
                      <div className="bg-white/20 p-5 rounded-3xl shadow-inner"><FileText className="w-12 h-12" /></div>
                      <div className="flex flex-col">
                        <span className="font-black truncate max-w-[300px] text-2xl leading-none">{attachedFile.fileName}</span>
                        <span className="text-xs font-black opacity-70 uppercase tracking-widest mt-3">Sẵn sàng trích xuất nguyên văn</span>
                      </div>
                    </div>
                    <button onClick={() => setAttachedFile(null)} className="p-5 hover:bg-red-500 bg-white/10 rounded-full transition-all shadow-xl active:scale-90"><Trash2 size={32} /></button>
                  </div>
                ) : (
                  <button onClick={() => fileInputRef.current?.click()} className="w-full border-4 border-dashed border-gray-100 p-16 rounded-[4rem] flex flex-col items-center justify-center text-gray-300 hover:border-blue-400 hover:text-blue-600 bg-gray-50/50 transition-all group active:scale-95 shadow-inner">
                    <div className="bg-white p-7 rounded-[2rem] shadow-xl mb-6 group-hover:scale-110 transition-transform">
                      <UploadCloud size={64} className="text-gray-200 group-hover:text-blue-600 transition-colors" />
                    </div>
                    <p className="font-black text-base uppercase tracking-[0.2em]">Tải lên tài liệu PDF / Ảnh</p>
                    <p className="text-[11px] mt-4 opacity-60 font-black uppercase tracking-widest text-center leading-relaxed">AI sẽ quét và lấy toàn bộ câu hỏi trắc nghiệm có trong file</p>
                    <input type="file" ref={fileInputRef} className="hidden" accept="image/*,.pdf,.txt" onChange={handleFileUpload} />
                  </button>
                )}
              </div>

              <button 
                onClick={handleAiGenerate}
                disabled={!topic.trim() && !attachedFile}
                className={`w-full py-8 rounded-[2.5rem] font-black text-2xl shadow-2xl transition active:scale-95 flex items-center justify-center gap-6 ${
                  (topic || attachedFile) ? 'bg-gradient-to-r from-blue-900 to-indigo-900 text-white hover:shadow-blue-500/40' : 'bg-gray-100 text-gray-300 cursor-not-allowed'
                }`}
              >
                <Cpu size={36} /> {attachedFile ? 'BẮT ĐẦU TRÍCH XUẤT' : 'TẠO CÂU HỎI NGAY'}
              </button>

              <div className="pt-14 border-t" ref={previewRef}>
                <div className="flex justify-between items-center mb-10 px-6">
                   <p className="text-[11px] font-black text-gray-400 uppercase tracking-[0.4em]">Danh sách câu hỏi ({currentQuestions.length})</p>
                   {currentQuestions.length > 0 && (
                     <button onClick={() => { if(confirm("Xóa toàn bộ câu hỏi hiện tại?")) setCurrentQuestions([]); }} className="text-xs font-black text-red-500 hover:text-red-700 uppercase tracking-widest border-b-2 border-red-100 pb-1 transition-all">Xóa sạch</button>
                   )}
                </div>
                <div className="space-y-6 max-h-[500px] overflow-y-auto pr-4 custom-scrollbar">
                  {currentQuestions.map((q, idx) => (
                    <div key={idx} className="p-8 bg-white border border-gray-100 rounded-[2.5rem] flex justify-between items-start shadow-sm hover:border-blue-200 transition-all hover:shadow-2xl group relative overflow-hidden">
                      <div className="absolute top-0 left-0 w-2 h-full bg-blue-600 opacity-0 group-hover:opacity-100 transition-all" />
                      <div className="flex-1 mr-10">
                        <div className="flex items-center gap-4 mb-5">
                          <span className="bg-blue-600 text-white text-xs font-black px-5 py-2 rounded-full uppercase shadow-lg">Câu {idx + 1}</span>
                        </div>
                        <div className="text-2xl font-bold text-gray-800 leading-snug" dangerouslySetInnerHTML={{ __html: q.q }} />
                      </div>
                      <button onClick={() => setCurrentQuestions(prev => prev.filter((_, i) => i !== idx))} className="text-gray-100 hover:text-red-500 p-4 transition-colors active:scale-90">
                        <Trash2 size={32} />
                      </button>
                    </div>
                  ))}
                  {currentQuestions.length === 0 && (
                    <div className="text-center py-32 border-4 border-dashed border-gray-50 rounded-[4rem] bg-gray-50/30">
                      <p className="text-gray-300 font-black italic text-lg uppercase tracking-[0.3em]">Kho dữ liệu đang trống</p>
                      <p className="text-xs text-gray-200 uppercase mt-5 font-black tracking-widest">Sử dụng AI để bắt đầu soạn đề</p>
                    </div>
                  )}
                </div>
              </div>
            </div>
          )}

          {activeTab === 'config' && (
            <div className="space-y-8 animate-in slide-in-from-bottom-4 duration-400">
              <p className="text-[11px] font-black text-gray-400 uppercase tracking-[0.2em] mb-10">Tùy chỉnh tốc độ quay</p>
              {[
                { l: '🚀 SIÊU TỐC', v: 1000, desc: 'Tốc độ 1 giây - Nhanh gọn, tiết kiệm thời gian.' },
                { l: '⚡ TIÊU CHUẨN', v: 3000, desc: 'Tốc độ 3 giây - Mặc định, cân bằng và rõ ràng.' },
                { l: '🐢 KỊCH TÍNH', v: 5000, desc: 'Tốc độ 5 giây - Tạo sự hồi hộp cao nhất cho lớp học.' }
              ].map(opt => (
                <button
                  key={opt.v}
                  onClick={() => setSpeed(opt.v as SpinSpeed)}
                  className={`w-full p-12 rounded-[3.5rem] border-2 text-left transition-all flex items-center justify-between group shadow-sm active:scale-[0.98] ${
                    speed === opt.v ? 'border-blue-600 bg-blue-50 shadow-2xl scale-[1.03]' : 'border-gray-100 hover:border-blue-200'
                  }`}
                >
                  <div className="flex flex-col">
                    <p className={`font-black text-3xl ${speed === opt.v ? 'text-blue-800' : 'text-gray-600'}`}>{opt.l}</p>
                    <p className={`text-sm mt-4 font-bold ${speed === opt.v ? 'text-blue-400' : 'text-gray-300'}`}>{opt.desc}</p>
                  </div>
                  {speed === opt.v && (
                    <div className="bg-blue-600 text-white p-4 rounded-full shadow-2xl scale-125">
                      <CheckCircle2 size={40} />
                    </div>
                  )}
                </button>
              ))}
            </div>
          )}
        </div>

        <div className="p-10 bg-gray-50/50 border-t backdrop-blur-md flex gap-10">
          <button onClick={handleSave} className="flex-[3] bg-gradient-to-r from-emerald-500 to-green-600 hover:from-emerald-600 hover:to-green-700 text-white font-black py-8 rounded-[2.5rem] shadow-2xl shadow-green-500/30 transition-all active:scale-95 uppercase tracking-[0.3em] text-2xl">LƯU THAY ĐỔI</button>
          <button onClick={onClose} className="flex-1 font-black text-gray-400 hover:text-gray-800 transition-all text-sm uppercase tracking-widest active:scale-90">Hủy</button>
        </div>
      </div>
    </div>
  );
};

export default SettingsModal;
