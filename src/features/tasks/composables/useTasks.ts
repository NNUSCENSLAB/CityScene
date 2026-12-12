import { ensureQualityExamples, tickQuality } from '../../quality/domain';
import { shallowRef } from "vue";
import { createRepository, STORAGE_KEY } from "../data/repository";
import { seededDatabase, tickRun, workingRun } from "../domain/model";
import { tickConflicts } from '../../conflicts/domain';
import { ensureExamples } from '../../conflicts/demos';
const storage = {
  getItem: (key: string) => window.localStorage.getItem(key),
  setItem: (key: string, value: string) =>
    window.localStorage.setItem(key, value),
};
export const taskRepository = createRepository(storage, () => { const db=seededDatabase();ensureExamples(db);ensureQualityExamples(db);return db });
if (!taskRepository.blocked) { try { taskRepository.transact(db => { ensureExamples(db);ensureQualityExamples(db) }); } catch { /* StorageNotice retains retry state */ } }
export const taskDatabase = shallowRef(taskRepository.state);
export const storageError = shallowRef(taskRepository.error);
export const storageBlocked = shallowRef(taskRepository.blocked);
export const savePending = shallowRef(Boolean(taskRepository.pending));
taskRepository.subscribe(() => {
  taskDatabase.value = taskRepository.state;
  storageError.value = taskRepository.error;
  storageBlocked.value = taskRepository.blocked;
  savePending.value = Boolean(taskRepository.pending);
});
window.addEventListener("storage", (event) => {
  if (event.key === STORAGE_KEY || event.key === null)
    taskRepository.conflict();
});
window.setInterval(() => {
  if (taskRepository.blocked || taskRepository.pending) return;
  try {
    taskRepository.transact((db) => {
      tickConflicts(db);
      tickQuality(db);
      for (const task of db.tasks) {
        const run = workingRun(task);
        if (run) tickRun(run, Date.now());
        if (run?.disposition === "discarded") task.currentRunId = undefined;
      }
    });
  } catch {
    /* storageError is rendered by the task views */
  }
}, 500);
