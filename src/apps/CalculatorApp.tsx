import React, { useState } from 'react';
import { Delete } from 'lucide-react';
import { safeEvalMath } from '../kernel/kernel';

export const CalculatorApp: React.FC = () => {
  const [expr, setExpr] = useState('');
  const [display, setDisplay] = useState('0');
  const [scientific, setScientific] = useState(false);
  const [history, setHistory] = useState<Array<{ expr: string; result: string }>>([]);

  const append = (val: string) => {
    setExpr((prev) => prev + val);
    setDisplay((prev) => (prev === '0' || prev === 'Error' ? val : prev + val));
  };

  const clear = () => {
    setExpr('');
    setDisplay('0');
  };

  const backspace = () => {
    setExpr((prev) => prev.slice(0, -1));
    setDisplay((prev) => (prev.length <= 1 ? '0' : prev.slice(0, -1)));
  };

  const evaluate = () => {
    const raw = expr || display;
    const res = safeEvalMath(raw);
    if (res === null) {
      setDisplay('Error');
      return;
    }
    const formatted = Number.isInteger(res) ? String(res) : String(Number(res.toFixed(8)));
    setHistory((prev) => [{ expr: raw, result: formatted }, ...prev.slice(0, 5)]);
    setExpr(formatted);
    setDisplay(formatted);
  };

  const btnBase =
    'h-11 rounded-lg text-sm font-medium transition-colors cursor-pointer flex items-center justify-center';
  const numBtn = `${btnBase} bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 text-slate-900 dark:text-slate-100`;
  const opBtn = `${btnBase} bg-slate-200 dark:bg-slate-700/80 hover:bg-slate-300 dark:hover:bg-slate-600 text-slate-900 dark:text-white`;
  const eqBtn = `${btnBase} bg-sky-600 hover:bg-sky-500 text-white font-semibold`;

  return (
    <div className="flex flex-col h-full p-3 bg-white dark:bg-[#0f141c] text-slate-900 dark:text-slate-100 gap-2.5">
      <div className="flex items-center justify-between text-xs">
        <span className="font-medium text-slate-500">{scientific ? 'Scientific' : 'Standard'}</span>
        <button
          type="button"
          onClick={() => setScientific((s) => !s)}
          className="px-2 py-0.5 rounded border border-slate-200 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
        >
          {scientific ? 'Standard' : 'Scientific'}
        </button>
      </div>

      {/* Display */}
      <div className="p-3 rounded-xl bg-slate-100 dark:bg-[#090d14] border border-slate-200 dark:border-slate-800 text-right">
        <div className="text-[11px] font-mono text-slate-500 truncate min-h-[16px]">
          {expr || '\u00A0'}
        </div>
        <div className="text-3xl font-semibold font-mono tabular-nums truncate mt-0.5">
          {display}
        </div>
      </div>

      {history.length > 0 && (
        <div className="text-[11px] font-mono text-slate-500 max-h-12 overflow-y-auto os-scroll text-right space-y-0.5">
          {history.slice(0, 2).map((h, i) => (
            <div key={i} className="truncate">{h.expr} = {h.result}</div>
          ))}
        </div>
      )}

      {scientific && (
        <div className="grid grid-cols-4 gap-1.5">
          {['sin(', 'cos(', 'tan(', 'sqrt(', 'log(', 'ln(', '^', 'pi'].map((fn) => (
            <button key={fn} type="button" onClick={() => append(fn)} className={`${opBtn} h-9 text-xs font-mono`}>
              {fn}
            </button>
          ))}
        </div>
      )}

      {/* Main Keypad */}
      <div className="grid grid-cols-4 gap-1.5 mt-auto">
        <button type="button" onClick={clear} className={`${opBtn} text-rose-600 dark:text-rose-400`}>C</button>
        <button type="button" onClick={() => append('(')} className={opBtn}>(</button>
        <button type="button" onClick={() => append(')')} className={opBtn}>)</button>
        <button type="button" onClick={backspace} aria-label="Backspace" className={opBtn}><Delete className="w-4 h-4" /></button>

        <button type="button" onClick={() => append('7')} className={numBtn}>7</button>
        <button type="button" onClick={() => append('8')} className={numBtn}>8</button>
        <button type="button" onClick={() => append('9')} className={numBtn}>9</button>
        <button type="button" onClick={() => append('/')} className={opBtn}>÷</button>

        <button type="button" onClick={() => append('4')} className={numBtn}>4</button>
        <button type="button" onClick={() => append('5')} className={numBtn}>5</button>
        <button type="button" onClick={() => append('6')} className={numBtn}>6</button>
        <button type="button" onClick={() => append('*')} className={opBtn}>×</button>

        <button type="button" onClick={() => append('1')} className={numBtn}>1</button>
        <button type="button" onClick={() => append('2')} className={numBtn}>2</button>
        <button type="button" onClick={() => append('3')} className={numBtn}>3</button>
        <button type="button" onClick={() => append('-')} className={opBtn}>−</button>

        <button type="button" onClick={() => append('0')} className={numBtn}>0</button>
        <button type="button" onClick={() => append('.')} className={numBtn}>.</button>
        <button type="button" onClick={evaluate} className={eqBtn}>=</button>
        <button type="button" onClick={() => append('+')} className={opBtn}>+</button>
      </div>
    </div>
  );
};
