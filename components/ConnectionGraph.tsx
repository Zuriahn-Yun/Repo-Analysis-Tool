
import React, { useEffect, useRef } from 'react';
import * as d3 from 'd3';
import { AnalysisResult } from '../types';

interface ConnectionGraphProps {
  analysis: AnalysisResult;
}

const ConnectionGraph: React.FC<ConnectionGraphProps> = ({ analysis }) => {
  const svgRef = useRef<SVGSVGElement>(null);

  useEffect(() => {
    if (!svgRef.current || !analysis.files.length) return;

    const width = 800;
    const height = 500;

    const svg = d3.select(svgRef.current);
    svg.selectAll("*").remove();

    const nodes = analysis.files.map(f => ({ id: f.path, group: 1 }));
    const links: any[] = [];

    analysis.files.forEach(f => {
      f.connections.forEach(conn => {
        // Only link if the target exists in our file list
        if (analysis.files.find(file => file.path === conn)) {
          links.push({ source: f.path, target: conn });
        }
      });
    });

    const simulation = d3.forceSimulation(nodes as any)
      .force("link", d3.forceLink(links).id((d: any) => d.id).distance(100))
      .force("charge", d3.forceManyBody().strength(-300))
      .force("center", d3.forceCenter(width / 2, height / 2));

    const link = svg.append("g")
      .attr("stroke", "#30363d")
      .attr("stroke-opacity", 0.6)
      .selectAll("line")
      .data(links)
      .join("line")
      .attr("stroke-width", 2);

    const node = svg.append("g")
      .selectAll("g")
      .data(nodes)
      .join("g")
      .call(d3.drag<any, any>()
        .on("start", dragstarted)
        .on("drag", dragged)
        .on("end", dragended) as any);

    node.append("circle")
      .attr("r", 8)
      .attr("fill", "#58a6ff");

    node.append("text")
      .text(d => d.id.split('/').pop() || '')
      .attr('x', 12)
      .attr('y', 4)
      .style("fill", "#c9d1d9")
      .style("font-size", "10px");

    simulation.on("tick", () => {
      link
        .attr("x1", (d: any) => d.source.x)
        .attr("y1", (d: any) => d.source.y)
        .attr("x2", (d: any) => d.target.x)
        .attr("y2", (d: any) => d.target.y);

      node
        .attr("transform", (d: any) => `translate(${d.x},${d.y})`);
    });

    function dragstarted(event: any) {
      if (!event.active) simulation.alphaTarget(0.3).restart();
      event.subject.fx = event.subject.x;
      event.subject.fy = event.subject.y;
    }

    function dragged(event: any) {
      event.subject.fx = event.x;
      event.subject.fy = event.y;
    }

    function dragended(event: any) {
      if (!event.active) simulation.alphaTarget(0);
      event.subject.fx = null;
      event.subject.fy = null;
    }

    return () => {
      simulation.stop();
    };
  }, [analysis]);

  return (
    <div className="bg-[#161b22] border border-[#30363d] rounded-lg p-4 overflow-hidden">
      <h3 className="text-lg font-semibold mb-4 flex items-center gap-2">
        <i className="fas fa-project-diagram text-blue-400"></i>
        File Dependency Map
      </h3>
      <div className="flex justify-center">
        <svg ref={svgRef} width="800" height="500" className="max-w-full h-auto"></svg>
      </div>
    </div>
  );
};

export default ConnectionGraph;
