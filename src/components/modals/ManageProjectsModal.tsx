import React, { useState } from 'react';
import { Check, Pencil, Plus, Trash2, X } from 'lucide-react';
import { ModalFrame } from './ModalFrame';
import type { Transaction } from '../../types/kasproyek';

interface ManageProjectsModalProps {
  projects: string[];
  activeProject: string;
  transactions: Transaction[];
  onClose: () => void;
  onAddProject: (name: string) => void;
  onRenameProject: (oldName: string, newName: string) => void;
  onDeleteProject: (name: string) => void;
  onSelectProject: (name: string) => void;
}

export const ManageProjectsModal: React.FC<ManageProjectsModalProps> = ({
  projects,
  activeProject,
  transactions,
  onClose,
  onAddProject,
  onRenameProject,
  onDeleteProject,
  onSelectProject,
}) => {
  const [newName, setNewName] = useState('');
  const [editingName, setEditingName] = useState<string | null>(null);
  const [renameDraft, setRenameDraft] = useState('');
  const [pendingDelete, setPendingDelete] = useState<string | null>(null);
  const [error, setError] = useState('');

  const getCount = (name: string) =>
    transactions.filter((tx) => (tx.project || 'PROYEK UTAMA') === name).length;

  const handleAdd = (e: React.FormEvent) => {
    e.preventDefault();
    const cleaned = newName.trim().toUpperCase();
    if (!cleaned) {
      setError('Nama proyek tidak boleh kosong.');
      return;
    }
    if (projects.includes(cleaned)) {
      setError('Proyek dengan nama tersebut sudah ada.');
      return;
    }
    setError('');
    onAddProject(cleaned);
    setNewName('');
  };

  const handleSaveRename = (oldName: string) => {
    const cleaned = renameDraft.trim().toUpperCase();
    if (!cleaned) {
      setError('Nama proyek tidak boleh kosong.');
      return;
    }
    if (cleaned !== oldName && projects.includes(cleaned)) {
      setError('Nama proyek sudah digunakan.');
      return;
    }
    setError('');
    if (cleaned !== oldName) {
      onRenameProject(oldName, cleaned);
    }
    setEditingName(null);
  };

  return (
    <ModalFrame
      title="Kelola Proyek"
      subtitle="Tambah, ubah nama, atau hapus daftar proyek Anda"
      maxWidthClass="max-w-lg"
      onClose={onClose}
    >
      <div className="p-5 space-y-5">
        <form onSubmit={handleAdd} className="space-y-2">
          <label htmlFor="newProjectName" className="block text-xs font-semibold text-slate-600">
            Tambah proyek baru
          </label>
          <div className="flex gap-2">
            <input
              id="newProjectName"
              type="text"
              value={newName}
              onChange={(e) => {
                setNewName(e.target.value.toUpperCase());
                if (error) setError('');
              }}
              placeholder="CONTOH: RENOVASI KANTOR / JALAN DESA"
              className="flex-1 px-3 py-2 rounded-lg border border-slate-300 text-xs font-semibold text-slate-900 uppercase outline-none focus:border-amber-500"
            />
            <button
              type="submit"
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-amber-500 hover:bg-amber-400 text-slate-950 text-xs font-bold whitespace-nowrap shrink-0 cursor-pointer"
            >
              <Plus className="w-3.5 h-3.5" />
              <span>Tambah</span>
            </button>
          </div>
          {error && <p className="text-xs font-medium text-rose-600">{error}</p>}
        </form>

        <div className="border border-slate-200 rounded-lg divide-y divide-slate-100">
          {projects.map((name) => {
            const count = getCount(name);
            const isActive = name === activeProject;
            const isEditing = editingName === name;
            const isDeleting = pendingDelete === name;

            return (
              <div key={name} className="p-3 flex flex-col gap-2">
                <div className="flex items-center justify-between gap-2">
                  {isEditing ? (
                    <div className="flex items-center gap-1.5 flex-1">
                      <input
                        type="text"
                        value={renameDraft}
                        onChange={(e) => setRenameDraft(e.target.value.toUpperCase())}
                        onKeyDown={(e) => {
                          if (e.key === 'Enter') handleSaveRename(name);
                          if (e.key === 'Escape') setEditingName(null);
                        }}
                        autoFocus
                        className="flex-1 px-2.5 py-1.5 rounded-md border border-amber-400 text-xs font-bold uppercase text-slate-900 outline-none"
                      />
                      <button
                        type="button"
                        onClick={() => handleSaveRename(name)}
                        title="Simpan nama"
                        className="p-1.5 rounded-md bg-emerald-600 text-white hover:bg-emerald-500 cursor-pointer"
                      >
                        <Check className="w-3.5 h-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={() => setEditingName(null)}
                        title="Batal"
                        className="p-1.5 rounded-md bg-slate-200 text-slate-700 hover:bg-slate-300 cursor-pointer"
                      >
                        <X className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  ) : (
                    <>
                      <button
                        type="button"
                        onClick={() => {
                          onSelectProject(name);
                          onClose();
                        }}
                        className="text-left min-w-0 flex-1 cursor-pointer"
                      >
                        <div className="text-xs font-bold text-slate-900 truncate">
                          {name}
                        </div>
                        <div className="text-[11px] text-slate-500 mt-0.5">
                          {count} transaksi{isActive ? ' · Sedang aktif' : ''}
                        </div>
                      </button>
                      <div className="flex items-center gap-1 shrink-0">
                        <button
                          type="button"
                          onClick={() => {
                            setEditingName(name);
                            setRenameDraft(name);
                            setPendingDelete(null);
                            setError('');
                          }}
                          title="Ubah nama proyek"
                          className="p-1.5 rounded-md text-slate-500 hover:text-amber-700 hover:bg-amber-50 cursor-pointer"
                        >
                          <Pencil className="w-3.5 h-3.5" />
                        </button>
                        <button
                          type="button"
                          disabled={projects.length <= 1}
                          onClick={() => {
                            setPendingDelete(isDeleting ? null : name);
                            setEditingName(null);
                          }}
                          title={
                            projects.length <= 1
                              ? 'Minimal satu proyek harus tersisa'
                              : 'Hapus proyek'
                          }
                          className="p-1.5 rounded-md text-slate-500 hover:text-rose-700 hover:bg-rose-50 disabled:opacity-30 disabled:cursor-not-allowed cursor-pointer"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </>
                  )}
                </div>

                {isDeleting && (
                  <div className="flex items-center justify-between gap-2 bg-rose-50 border border-rose-200 rounded-lg px-3 py-2">
                    <span className="text-[11px] font-medium text-rose-800">
                      Hapus proyek ini beserta {count} transaksinya?
                    </span>
                    <div className="flex items-center gap-1.5 shrink-0">
                      <button
                        type="button"
                        onClick={() => setPendingDelete(null)}
                        className="px-2.5 py-1 rounded-md bg-white border border-slate-200 text-[11px] font-semibold text-slate-700 cursor-pointer"
                      >
                        Batal
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          onDeleteProject(name);
                          setPendingDelete(null);
                        }}
                        className="px-2.5 py-1 rounded-md bg-rose-600 text-white text-[11px] font-bold hover:bg-rose-500 cursor-pointer"
                      >
                        Hapus
                      </button>
                    </div>
                  </div>
                )}
              </div>
            );
          })}
        </div>
      </div>
    </ModalFrame>
  );
};
