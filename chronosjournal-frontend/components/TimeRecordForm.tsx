"use client";

import { useState, FormEvent } from "react";
import { ethers } from "ethers";

export type TimeRecordFormData = {
  duration: number;
  category: number;
  tags: string[];
};

const CATEGORIES = [
  { value: 1, label: "Work" },
  { value: 2, label: "Study" },
  { value: 3, label: "Rest" },
  { value: 4, label: "Other" },
];

export function TimeRecordForm({
  initialData,
  onSubmit,
  onCancel,
  isLoading = false,
}: {
  initialData?: TimeRecordFormData;
  onSubmit: (data: TimeRecordFormData) => Promise<void>;
  onCancel?: () => void;
  isLoading?: boolean;
}) {
  const [duration, setDuration] = useState(initialData?.duration?.toString() || "");
  const [category, setCategory] = useState(initialData?.category?.toString() || "1");
  const [tagsInput, setTagsInput] = useState(initialData?.tags?.join(", ") || "");
  const [error, setError] = useState<string | null>(null);

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setError(null);

    const durationNum = parseInt(duration, 10);
    if (isNaN(durationNum) || durationNum <= 0) {
      setError("Duration must be a positive number");
      return;
    }

    const categoryNum = parseInt(category, 10);
    if (categoryNum < 1 || categoryNum > 4) {
      setError("Invalid category");
      return;
    }

    const tags = tagsInput
      .split(",")
      .map((t) => t.trim())
      .filter((t) => t.length > 0);

    try {
      await onSubmit({
        duration: durationNum,
        category: categoryNum,
        tags,
      });
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to save record");
    }
  };

  return (
    <form onSubmit={handleSubmit} className="space-y-4">
      <div>
        <label htmlFor="duration" className="block text-sm font-medium mb-2">
          Duration (minutes)
        </label>
        <input
          id="duration"
          type="number"
          min="1"
          value={duration}
          onChange={(e) => setDuration(e.target.value)}
          className="w-full px-3 py-2 border border-input rounded-md bg-background"
          required
          disabled={isLoading}
        />
      </div>

      <div>
        <label htmlFor="category" className="block text-sm font-medium mb-2">
          Category
        </label>
        <select
          id="category"
          value={category}
          onChange={(e) => setCategory(e.target.value)}
          className="w-full px-3 py-2 border border-input rounded-md bg-background"
          required
          disabled={isLoading}
        >
          {CATEGORIES.map((cat) => (
            <option key={cat.value} value={cat.value}>
              {cat.label}
            </option>
          ))}
        </select>
      </div>

      <div>
        <label htmlFor="tags" className="block text-sm font-medium mb-2">
          Tags (comma-separated)
        </label>
        <input
          id="tags"
          type="text"
          value={tagsInput}
          onChange={(e) => setTagsInput(e.target.value)}
          placeholder="e.g. project, meeting, urgent"
          className="w-full px-3 py-2 border border-input rounded-md bg-background"
          disabled={isLoading}
        />
      </div>

      {error && (
        <div className="text-red-600 dark:text-red-400 text-sm">{error}</div>
      )}

      <div className="flex gap-3">
        <button
          type="submit"
          disabled={isLoading}
          className="px-4 py-2 bg-primary text-primary-foreground rounded-md hover:bg-primary/90 disabled:opacity-50"
        >
          {isLoading ? "Saving..." : initialData ? "Update" : "Add Record"}
        </button>
        {onCancel && (
          <button
            type="button"
            onClick={onCancel}
            disabled={isLoading}
            className="px-4 py-2 border border-border rounded-md hover:bg-muted disabled:opacity-50"
          >
            Cancel
          </button>
        )}
      </div>
    </form>
  );
}
