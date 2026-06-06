import type { Project } from "@/lib/domain/types";
import { type ProjectRepository, type ProjectSummary, toSummary } from "./types";

export class InMemoryProjectRepository implements ProjectRepository {
  private store = new Map<string, Project>();

  async create(project: Project): Promise<Project> {
    this.store.set(project.id, project);
    return project;
  }

  async get(id: string): Promise<Project | null> {
    return this.store.get(id) ?? null;
  }

  async save(project: Project): Promise<Project> {
    this.store.set(project.id, project);
    return project;
  }

  async list(): Promise<ProjectSummary[]> {
    return [...this.store.values()]
      .sort((a, b) => b.createdAt.localeCompare(a.createdAt))
      .map(toSummary);
  }
}
