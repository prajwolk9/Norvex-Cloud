import type { Material } from "@/lib/types";
import { displayContent } from "@/lib/presentation";
import { usePortalWorkspace } from "../PortalWorkspaceContext";

export default function PortalMaterials({ materials }: { materials: Material[] }) {
  const { language, t } = usePortalWorkspace();
  return (
    <div className="rbp-material-list">
      {materials.map((material, index) => (
        <details key={index}>
          <summary>{displayContent(material.title, language)}</summary>
          <div className="rbp-material">
            {displayContent(material.body, language)}
            {material.url && (
              <p>
                <a href={material.url} target="_blank" rel="noopener noreferrer">
                  {t("Open material", "打开材料")}
                </a>
              </p>
            )}
          </div>
        </details>
      ))}
    </div>
  );
}
