import { Plus } from "lucide-react";
import { Link } from "react-router-dom";
import { Pending } from "../../components/problem.tsx";
import { Button } from "../../components/ui/button.tsx";
import { Card } from "../../components/ui/card.tsx";
import { Pill } from "../../components/ui/pill.tsx";
import { Table, Td, Th, Tr } from "../../components/ui/table.tsx";
import { shortDate } from "../../lib/format.ts";
import { useSession } from "../../lib/session.tsx";
import { useResource } from "../../lib/use-resource.ts";

export function TaLabsPage() {
  const { api } = useSession();
  const { data, error } = useResource("ta-labs", async (signal) => {
    const classes = await api.classes(signal);
    return Promise.all(
      classes.map(async (group) => ({
        ...group,
        labs: await api.labs(group.id, signal),
      })),
    );
  });
  if (!data) return <Pending error={error} />;
  return (
    <div className="mx-auto max-w-[1080px] space-y-8 p-6">
      {data.length === 0 && (
        <p className="text-muted">Bạn chưa được phân công lớp nào.</p>
      )}
      {data.map((group) => (
        <section key={group.id} className="space-y-4">
          <div className="flex items-end justify-between">
            <div>
              <p className="text-muted">Lớp</p>
              <h1 className="text-2xl font-bold">{group.name}</h1>
            </div>
            <Button asChild variant="accent">
              <Link to={`/classes/${group.id}/labs/new`}>
                <Plus className="size-4" /> Tạo lab
              </Link>
            </Button>
          </div>
          <Card>
            <Table>
              <thead>
                <tr>
                  <Th>Tên lab</Th>
                  <Th>Tạo lúc</Th>
                  <Th>Hạn nộp</Th>
                  <Th>Trạng thái</Th>
                  <Th />
                </tr>
              </thead>
              <tbody>
                {group.labs.map((lab) => (
                  <Tr key={lab.id}>
                    <Td>
                      <Link
                        to={`/labs/${lab.id}`}
                        className="hover:text-accent"
                      >
                        {lab.title}
                      </Link>
                    </Td>
                    <Td className="text-muted">{shortDate(lab.createdAt)}</Td>
                    <Td className="text-muted">
                      {lab.deadline ? shortDate(lab.deadline) : "Không có"}
                    </Td>
                    <Td>
                      {lab.publishedAt ? (
                        <Pill tone="info">
                          Đã công bố {shortDate(lab.publishedAt)}
                        </Pill>
                      ) : (
                        <Pill tone="warn">Đang mở</Pill>
                      )}
                    </Td>
                    <Td className="space-x-4 text-right">
                      <Link
                        to={`/labs/${lab.id}/review`}
                        className="text-info hover:underline"
                      >
                        Review
                      </Link>
                      <Link
                        to={`/labs/${lab.id}/appeals`}
                        className="text-info hover:underline"
                      >
                        Phúc khảo
                      </Link>
                    </Td>
                  </Tr>
                ))}
              </tbody>
            </Table>
            {group.labs.length === 0 && (
              <p className="border-t p-4 text-muted">Lớp chưa có lab nào.</p>
            )}
          </Card>
        </section>
      ))}
    </div>
  );
}
