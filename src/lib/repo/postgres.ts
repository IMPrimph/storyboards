import { eq } from "drizzle-orm";
import { getDb } from "@/lib/db/client";
import { projects } from "@/lib/db/schema";
import { Project } from "@/lib/domain/types";
import { type ProjectRepository, type ProjectSummary, toSummary } from "./types";

export class PostgresProjectRepository implements ProjectRepository {
  private async upsert(project: Project): Promise<Project> {
    await getDb()
      .insert(projects)
      .values({ id: project.id, data: project })
      .onConflictDoUpdate({ target: projects.id, set: { data: project } });
    return project;
  }

  create(project: Project): Promise<Project> {
    return this.upsert(project);
  }

  save(project: Project): Promise<Project> {
    return this.upsert(project);
  }

  async get(id: string): Promise<Project | null> {
    const rows = await getDb()
      .select()
      .from(projects)
      .where(eq(projects.id, id))
      .limit(1);
    if (rows.length === 0) return null;
    return Project.parse(rows[0].data);
  }

  async list(): Promise<ProjectSummary[]> {
    const rows = await getDb().select().from(projects);
    const parsed: Project[] = [];
    for (const r of rows) {
      const res = Project.safeParse(r.data);
      if (res.success) parsed.push(res.data);
    }
    return parsed
      .sort((a, b) => b.createdAt.localeCompare(a.createdAt))
      .map(toSummary);
  }
}
