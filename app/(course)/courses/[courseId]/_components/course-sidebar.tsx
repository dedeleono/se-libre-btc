"use client";

import Link from "next/link";
import { LayoutDashboard } from "lucide-react";
import {
  Accordion,
  AccordionContent,
  AccordionItem,
  AccordionTrigger,
} from "@/components/ui/accordion";
import { CourseSidebarItem } from "./course-sidebar-item";
import type { ChapterAccess } from "@/lib/chapter-access-rule";
import type { CourseNavTree } from "@/lib/course-nav-tree";
import { cn } from "@/lib/utils";
import GuateLibreLogo from "@/components/guate-libre-logo";
import { Button } from "@/components/ui/button";
import { useLocale } from "@/lib/i18n";

interface CourseSidebarProps {
  course: CourseNavTree;
  isAuthenticated: boolean;
  currentUserRole?: string | null;
  chapterAccess: Record<string, ChapterAccess>;
}

export const CourseSidebar = ({
  course,
  isAuthenticated,
  currentUserRole,
  chapterAccess,
}: CourseSidebarProps) => {
  const { t } = useLocale();
  const canReturnToDashboard = isAuthenticated && currentUserRole === "STUDENT";

  return (
    <div className="flex h-full flex-col overflow-y-auto border-r-2 border-foreground bg-background">
      <div className="flex flex-col border-b-2 border-foreground p-6">
        <GuateLibreLogo width={150} priority className="mb-4" />
        {canReturnToDashboard && (
          <Button
            asChild
            variant="outline"
            size="sm"
            className="mb-5 w-full justify-start"
          >
            <Link href="/student">
              <LayoutDashboard data-icon="inline-start" />
              {t.nav.dashboard}
            </Link>
          </Button>
        )}
        <div className="page-eyebrow">{t.admin.lesson}</div>
        <p className="dl-display mt-3 text-3xl text-balance">{course.title}</p>
      </div>
      <div className="flex flex-col w-full">
        <Accordion type="single" collapsible className="w-full">
          {course.modules.map((module) => (
            <AccordionItem value={module.id} key={module.id}>
              <AccordionTrigger
                className={cn(
                  "px-6 text-sm font-bold uppercase tracking-[0.08em] transition-colors",
                  "data-[state=open]:bg-secondary data-[state=open]:text-foreground",
                )}
              >
                {module.title}
              </AccordionTrigger>
              <AccordionContent className="flex flex-col">
                {module.chapters.map((chapter) => {
                  const access = chapterAccess[chapter.id];
                  return (
                  <div
                    key={chapter.id}
                    className="relative ml-6 border-l-2 border-foreground/20 pl-1"
                  >
                    <CourseSidebarItem
                      id={chapter.id}
                      label={chapter.title}
                      isCompleted={chapter.isCompleted}
                      courseId={course.id}
                      isCourseFree={course.isFree}
                      isLocked={access?.accessible !== true}
                      type={chapter.type}
                      isAccessible={access?.accessible === true}
                      lockReason={access && !access.accessible ? access.reason : undefined}
                    />
                  </div>
                  );
                })}
              </AccordionContent>
            </AccordionItem>
          ))}
        </Accordion>
        {/* {isAuthenticated && course.attachments.length > 0 && (
          <div className="mt-auto p-6">
            <div className="flex items-center gap-x-2 font-semibold">
              <File className="h-5 w-5 text-primary dark:text-white/80" />
              <span>Course attachments</span>
            </div>
            <div className="mt-2 space-y-2">
              {course.attachments.map((attachment) => (
                <a
                  key={attachment.id}
                  href={attachment.url}
                  target="_blank"
                  className="flex items-center p-3 w-full bg-primary/5 hover:bg-primary/10 dark:bg-primary/10 dark:hover:bg-primary/20 rounded-md text-sm font-medium transition"
                >
                  <FileText className="h-4 w-4 mr-2 text-primary dark:text-white/80" />
                  <p className="line-clamp-1">{attachment.name}</p>
                </a>
              ))}
            </div>
          </div>
        )} */}
      </div>
    </div>
  );
};
