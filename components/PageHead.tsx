export const PageHead = ({ title, about, children }: { title: string; about?: React.ReactNode; children?: React.ReactNode }) => (
  <div className="head">
    <div>
      <h1>{title}</h1>
      {about && <p>{about}</p>}
    </div>
    {children && <div className="head-end">{children}</div>}
  </div>
);
